import { DispatchEvent, EventQueue } from './types';

export type SmsLogger = (smsText: string, event: DispatchEvent) => void;

export function formatSmsNotification(event: DispatchEvent): string {
  if (event.type === 'booking.assigned') {
    const {
      patientName,
      phone,
      vehicleNumber,
      ambulanceType,
      etaMinutes,
      destinationHospital
    } = event.payload;
    const etaPart =
      etaMinutes !== null ? ` Estimated arrival: ${etaMinutes} min.` : '';
    return `[SMS -> ${phone}] Hello ${patientName}, RED.Health ambulance ${vehicleNumber} (${ambulanceType}) has been assigned for your trip to ${destinationHospital}.${etaPart}`;
  }

  const { patientName, phone, destinationHospital } = event.payload;
  return `[SMS -> ${phone}] Hello ${patientName}, your RED.Health ambulance trip to ${destinationHospital} is now completed. Wishing you a safe recovery.`;
}

export function registerNotificationConsumer(
  queue: EventQueue,
  logger: SmsLogger = (smsText) => {
    console.log(smsText);
  }
): void {
  queue.subscribe(async (event) => {
    const smsText = formatSmsNotification(event);
    logger(smsText, event);
  });
}
