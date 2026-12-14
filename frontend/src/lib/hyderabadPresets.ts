export interface HyderabadPreset {
  readonly label: string;
  readonly lat: number;
  readonly lng: number;
  readonly hospital: string;
}

export const HYDERABAD_PRESETS: readonly HyderabadPreset[] = [
  {
    label: 'Banjara Hills -> Care Hospital',
    lat: 17.4126,
    lng: 78.4483,
    hospital: 'Care Hospitals, Banjara Hills'
  },
  {
    label: 'HITEC City -> AIG Gachibowli',
    lat: 17.4486,
    lng: 78.3808,
    hospital: 'AIG Hospitals, Gachibowli'
  },
  {
    label: 'Jubilee Hills -> Apollo Hospitals',
    lat: 17.4311,
    lng: 78.4112,
    hospital: 'Apollo Hospitals, Jubilee Hills'
  },
  {
    label: 'Secunderabad -> KIMS Hospital',
    lat: 17.4368,
    lng: 78.4856,
    hospital: 'KIMS Hospital, Secunderabad'
  },
  {
    label: 'Somajiguda -> Yashoda Hospital',
    lat: 17.4239,
    lng: 78.4596,
    hospital: 'Yashoda Hospitals, Somajiguda'
  }
];
