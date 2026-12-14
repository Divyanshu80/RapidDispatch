import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { Database } from '../src/db/pool';
import { InMemoryEventQueue } from '../src/queue/inMemoryQueue';
import { registerNotificationConsumer } from '../src/queue/notificationConsumer';
import { createTestDatabase } from './helpers/testDb';

interface TestContext {
  readonly db: Database;
  readonly resetDb: () => Promise<void>;
  readonly queue: InMemoryEventQueue;
  readonly smsLogs: readonly string[];
  readonly app: ReturnType<typeof createApp>;
}

describe('RapidDispatch API integration tests', () => {
  const ctx: { current: TestContext | null } = { current: null };
  const setupRef: { db?: Database; reset?: () => Promise<void> } = {};

  beforeAll(async () => {
    const setup = await createTestDatabase();
    Object.assign(setupRef, { db: setup.db, reset: setup.reset });
  });

  beforeEach(async () => {
    if (!setupRef.db || !setupRef.reset) {
      throw new Error('Test database not initialized');
    }
    await setupRef.reset();
    const queue = new InMemoryEventQueue();
    const logHolder: { items: readonly string[] } = { items: [] };
    registerNotificationConsumer(queue, (sms) => {
      Object.assign(logHolder, { items: [...logHolder.items, sms] });
    });
    queue.start();
    const app = createApp({ db: setupRef.db, queue });
    Object.assign(ctx, {
      current: {
        db: setupRef.db,
        resetDb: setupRef.reset,
        queue,
        get smsLogs() {
          return logHolder.items;
        },
        app
      }
    });
  });

  afterAll(async () => {
    await ctx.current?.queue.close();
    await setupRef.db?.close();
  });

  it('seeds at least 10 Hyderabad ambulances with audit fields', async () => {
    const { app } = ctx.current!;
    const res = await request(app).get('/ambulances');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(10);

    const first = res.body.data[0];
    expect(first).toMatchObject({
      status: 'available',
      isActive: true
    });
    expect(first.createdAt).toBeTruthy();
    expect(first.updatedAt).toBeTruthy();
  });

  it('validates booking creation and returns clear 400 errors', async () => {
    const { app } = ctx.current!;
    const invalidRes = await request(app).post('/bookings').send({
      patientName: 'A',
      phone: '12',
      pickupLat: 95,
      pickupLng: 78.4,
      destinationHospital: '',
      priority: 'extreme'
    });

    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalidRes.body.error.message).toBeTruthy();
  });

  it('creates a booking, filters, paginates, and returns status history', async () => {
    const { app } = ctx.current!;
    const normalRes = await request(app).post('/bookings').send({
      patientName: 'Ramesh Rao',
      phone: '+91-9848011111',
      pickupLat: 17.4156,
      pickupLng: 78.4347,
      destinationHospital: 'Care Hospitals, Banjara Hills',
      priority: 'normal'
    });
    expect(normalRes.status).toBe(201);
    expect(normalRes.body.status).toBe('requested');
    expect(normalRes.body.isActive).toBe(true);
    expect(normalRes.body.statusHistory).toHaveLength(1);
    expect(normalRes.body.statusHistory[0].status).toBe('requested');

    const criticalRes = await request(app).post('/bookings').send({
      patientName: 'Sita Devi',
      phone: '+91-9848022222',
      pickupLat: 17.4435,
      pickupLng: 78.3772,
      destinationHospital: 'AIG Hospitals, Gachibowli',
      priority: 'critical'
    });
    expect(criticalRes.status).toBe(201);

    const listRes = await request(app).get('/bookings?page=1&limit=10');
    expect(listRes.status).toBe(200);
    expect(listRes.body.pagination.total).toBe(2);
    expect(listRes.body.data[0].priority).toBe('critical');
    expect(listRes.body.data[1].priority).toBe('normal');

    const filteredRes = await request(app).get('/bookings?priority=critical');
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data).toHaveLength(1);
    expect(filteredRes.body.data[0].id).toBe(criticalRes.body.id);

    const detailRes = await request(app).get(`/bookings/${criticalRes.body.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.statusHistory).toHaveLength(1);
  });

  it('assigns nearest ALS to critical bookings and falls back to BLS if no ALS is free', async () => {
    const { app, db } = ctx.current!;
    const criticalBooking = await request(app).post('/bookings').send({
      patientName: 'Vikram Reddy',
      phone: '+91-9848033333',
      pickupLat: 17.4402,
      pickupLng: 78.3490,
      destinationHospital: 'AIG Hospitals, Gachibowli',
      priority: 'critical'
    });

    const assignRes = await request(app).post(
      `/bookings/${criticalBooking.body.id}/assign`
    );
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.status).toBe('assigned');
    expect(assignRes.body.assignedAmbulance.type).toBe('ALS');
    expect(assignRes.body.assignedAmbulance.vehicleNumber).toBe('TS-09-EM-1003');
    expect(assignRes.body.etaMinutes).toBeGreaterThanOrEqual(2);

    await db.query(`UPDATE ambulances SET status = 'busy' WHERE type = 'ALS'`);

    const secondCritical = await request(app).post('/bookings').send({
      patientName: 'Ananya Sharma',
      phone: '+91-9848044444',
      pickupLat: 17.4402,
      pickupLng: 78.3490,
      destinationHospital: 'AIG Hospitals, Gachibowli',
      priority: 'critical'
    });

    const fallbackRes = await request(app).post(
      `/bookings/${secondCritical.body.id}/assign`
    );
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body.assignedAmbulance.type).toBe('BLS');
    expect(fallbackRes.body.assignedAmbulance.vehicleNumber).toBe('TS-09-EM-1004');
  });

  it('assigns nearest available ambulance regardless of type for normal/urgent bookings', async () => {
    const { app } = ctx.current!;
    const normalBooking = await request(app).post('/bookings').send({
      patientName: 'Kiran Kumar',
      phone: '+91-9848055555',
      pickupLat: 17.4401,
      pickupLng: 78.3490,
      destinationHospital: 'Continental Hospital',
      priority: 'normal'
    });

    const assignRes = await request(app).post(
      `/bookings/${normalBooking.body.id}/assign`
    );
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.assignedAmbulance.vehicleNumber).toBe('TS-09-EM-1004');
  });

  it('prevents double assignment when two dispatchers click assign concurrently', async () => {
    const { app, db } = ctx.current!;
    await db.query(
      `UPDATE ambulances SET status = 'busy' WHERE vehicle_number <> 'TS-09-EM-1001'`
    );

    const b1 = await request(app).post('/bookings').send({
      patientName: 'Patient One',
      phone: '+91-9848066661',
      pickupLat: 17.4156,
      pickupLng: 78.4347,
      destinationHospital: 'Care Banjara Hills',
      priority: 'urgent'
    });

    const b2 = await request(app).post('/bookings').send({
      patientName: 'Patient Two',
      phone: '+91-9848066662',
      pickupLat: 17.4160,
      pickupLng: 78.4350,
      destinationHospital: 'Care Banjara Hills',
      priority: 'urgent'
    });

    const [res1, res2] = await Promise.all([
      request(app).post(`/bookings/${b1.body.id}/assign`),
      request(app).post(`/bookings/${b2.body.id}/assign`)
    ]);

    const statuses = [...[res1.status, res2.status]].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    await db.query(`UPDATE ambulances SET status = 'available'`);
    const b3 = await request(app).post('/bookings').send({
      patientName: 'Patient Three',
      phone: '+91-9848066663',
      pickupLat: 17.4156,
      pickupLng: 78.4347,
      destinationHospital: 'Apollo Jubilee Hills',
      priority: 'critical'
    });

    const [same1, same2] = await Promise.all([
      request(app).post(`/bookings/${b3.body.id}/assign`),
      request(app).post(`/bookings/${b3.body.id}/assign`)
    ]);

    expect([...[same1.status, same2.status]].sort((a, b) => a - b)).toEqual([
      200, 409
    ]);
  });

  it('enforces strict lifecycle, releases ambulance on completion/cancellation, and emits SMS events', async () => {
    const { app } = ctx.current!;
    const createRes = await request(app).post('/bookings').send({
      patientName: 'Meera Nair',
      phone: '+91-9848077777',
      pickupLat: 17.4399,
      pickupLng: 78.4983,
      destinationHospital: 'KIMS Secunderabad',
      priority: 'critical'
    });
    const bookingId = createRes.body.id as string;

    const assignRes = await request(app).post(`/bookings/${bookingId}/assign`);
    expect(assignRes.status).toBe(200);
    const ambulanceId = assignRes.body.assignedAmbulanceId as string;

    const badJump = await request(app)
      .patch(`/bookings/${bookingId}/status`)
      .send({ status: 'to_hospital' });
    expect(badJump.status).toBe(409);

    for (const nextStatus of [
      'en_route',
      'at_pickup',
      'to_hospital'
    ] as const) {
      const stepRes = await request(app)
        .patch(`/bookings/${bookingId}/status`)
        .send({ status: nextStatus });
      expect(stepRes.status).toBe(200);
      expect(stepRes.body.status).toBe(nextStatus);
    }

    const cancelTooLate = await request(app)
      .patch(`/bookings/${bookingId}/status`)
      .send({ status: 'cancelled' });
    expect(cancelTooLate.status).toBe(409);

    const completeRes = await request(app)
      .patch(`/bookings/${bookingId}/status`)
      .send({ status: 'completed' });
    expect(completeRes.status).toBe(200);
    expect(
      completeRes.body.statusHistory.map((h: { status: string }) => h.status)
    ).toEqual([
      'requested',
      'assigned',
      'en_route',
      'at_pickup',
      'to_hospital',
      'completed'
    ]);

    const ambCheck = await request(app).get('/ambulances');
    const releasedAmb = ambCheck.body.data.find(
      (a: { id: string }) => a.id === ambulanceId
    );
    expect(releasedAmb.status).toBe('available');

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(ctx.current!.smsLogs).toHaveLength(2);
    expect(ctx.current!.smsLogs[0]).toContain('+91-9848077777');
    expect(ctx.current!.smsLogs[0]).toContain('assigned');
    expect(ctx.current!.smsLogs[1]).toContain('completed');

    const cancelableRes = await request(app).post('/bookings').send({
      patientName: 'Suresh Babu',
      phone: '+91-9848088888',
      pickupLat: 17.4375,
      pickupLng: 78.4482,
      destinationHospital: 'Yashoda Somajiguda',
      priority: 'urgent'
    });
    const cId = cancelableRes.body.id as string;
    const cAssign = await request(app).post(`/bookings/${cId}/assign`);
    const cAmbId = cAssign.body.assignedAmbulanceId as string;

    await request(app)
      .patch(`/bookings/${cId}/status`)
      .send({ status: 'en_route' });

    const cancelOk = await request(app)
      .patch(`/bookings/${cId}/status`)
      .send({ status: 'cancelled' });
    expect(cancelOk.status).toBe(200);
    expect(cancelOk.body.status).toBe('cancelled');

    const ambAfterCancel = await request(app).get('/ambulances');
    const freed = ambAfterCancel.body.data.find(
      (a: { id: string }) => a.id === cAmbId
    );
    expect(freed.status).toBe('available');
  });

  it('returns daily summary analytics', async () => {
    const { app } = ctx.current!;
    const created = await request(app).post('/bookings').send({
      patientName: 'Divya P',
      phone: '+91-9848099999',
      pickupLat: 17.4326,
      pickupLng: 78.4071,
      destinationHospital: 'Apollo Jubilee Hills',
      priority: 'normal'
    });
    await request(app).post(`/bookings/${created.body.id}/assign`);

    const summaryRes = await request(app).get('/analytics/daily-summary');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.totalBookings).toBe(1);
    expect(summaryRes.body.countsByStatus.assigned).toBe(1);
  });
});
