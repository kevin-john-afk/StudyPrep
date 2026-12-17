// Team credits shown in Settings → About the developers.
//
// `photo` is optional. Drop a square image into assets/developers/, require it
// here, and the row shows the picture instead of initials.
//
// Edit this file to change what the app says about the people who built it.
// `roles` is shown under the name, joined with a middot; an empty list shows
// just the name. `url` is optional: when present the row becomes a link.
export const DEVELOPERS = [
  {
    name: 'Aleksis Ong',
    roles: ['Project Leader', 'Lead Developer', 'Pitch Lead'],
    photo: require('../../assets/developers/aleksis-ong.jpg'),
    url: '',
  },
  {
    name: 'Ciara Fhe Mendoza',
    roles: ['Documentation', 'App tester'],
    photo: require('../../assets/developers/ciara-mendoza.jpg'),
    url: '',
  },
  {
    name: 'Eloisa Coralde',
    roles: ['Documentation', 'App tester'],
    photo: require('../../assets/developers/eloisa-coralde.jpg'),
    url: '',
  },
  {
    name: 'Florenzoe Estacion',
    roles: ['Developer', 'App tester'],
    photo: require('../../assets/developers/florenzoe-estacion.jpg'),
    url: '',
  },
  {
    name: 'Francisco Rashaun',
    roles: ['UX/UI Designer', 'App tester'],
    photo: require('../../assets/developers/francisco-rashaun.jpg'),
    url: '',
  },
  {
    name: 'Katrina Elise Encabo',
    roles: ['UX/UI Designer', 'App tester'],
    photo: require('../../assets/developers/katrina-encabo.jpg'),
    url: '',
  },
  {
    name: 'Kevin John',
    roles: ['UX/UI Designer', 'App tester'],
    photo: require('../../assets/developers/kevin-pataray.jpg'),
    url: '',
  },
];

export const PROJECT = {
  name: 'StudyPrep',
  course: 'DCIT 26',
  version: '1.0.0',
  stack: 'React Native · Expo · Express · MongoDB',
};

/** "Aleksis Ong" -> "AO"; single names fall back to one letter. */
export function developerInitials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}
