CREATE TABLE IF NOT EXISTS ambulances (
  id UUID PRIMARY KEY,
  vehicle_number TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('BLS', 'ALS')),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'busy')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY,
  patient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  destination_hospital TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'urgent', 'normal')),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (
    status IN (
      'requested',
      'assigned',
      'en_route',
      'at_pickup',
      'to_hospital',
      'completed',
      'cancelled'
    )
  ),
  assigned_ambulance_id UUID REFERENCES ambulances(id),
  eta_minutes INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_status_history (
  id UUID PRIMARY KEY,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (
    status IN (
      'requested',
      'assigned',
      'en_route',
      'at_pickup',
      'to_hospital',
      'completed',
      'cancelled'
    )
  ),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ambulances_available_active
  ON ambulances (status, type)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_bookings_status_priority_active
  ON bookings (status, priority, created_at DESC)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_booking_history_booking_id
  ON booking_status_history (booking_id, changed_at ASC)
  WHERE is_active = TRUE;
