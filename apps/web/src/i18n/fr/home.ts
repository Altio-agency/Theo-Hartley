import type { Messages } from '../index';

export const home: Messages['home'] = {
  seoTitle: 'Voyages en petit groupe à travers le Maroc en bus scolaire',
  hero: {
    eyebrow: 'Atlas de terrain n° 14 · N 35°46′ O 5°48′ · Tanger',
    title: 'Le *grand détour* du Maroc.',
    lead: 'Un bus scolaire reconstruit à la main. Douze places, un nouvel itinéraire chaque mois, et de la place pour suivre dans votre propre véhicule. Venez, et apportez de la patience.',
    seatsOnBoard: 'Places à bord',
    routePerMonth: 'Nouvel itinéraire par mois',
    ownVehicle: 'Dans votre véhicule',
    plusYou: '+ vous',
    sticker: '5 places restantes · 6 déc.',
    plate1: 'Planche 01 · Le bus au pied des collines',
    plate2: 'Planche 24 · Dernière lumière',
  },
  board: {
    kicker: '01 / Voyages',
    title: 'Départs.',
    lead: 'Quatre routes sont ouvertes à la réservation. Choisissez une place dans le bus, ou suivez l’itinéraire dans votre propre véhicule.',
    date: 'Date',
    route: 'Itinéraire',
    days: 'Jours',
    seats: 'Places',
    from: 'Dès',
    rule: 'Retenez jusqu’à trois voyages à la fois, puis faites une pause de trois mois pour que chacun ait son tour. Vous suivez dans votre véhicule ? Même itinéraire, dès {price}.',
  },
  bus: {
    kicker: '02 / Le bus',
    title: 'Quarante sièges en moins. *Une maison en plus.*',
    legend: 'Légende',
    items: ['Plancher en bois, posé à la main', 'Cuisine de bord', 'Toit solaire, 600 W', 'Une table, douze places'],
    log: 'Lire le journal de construction →',
    alt: 'Le long couloir du bus avec son plancher en bois, sa cuisine et sa longue table',
  },
  route: { kicker: '03 / L’itinéraire du mois', title: '2 040 km. *Sept étapes.*' },
  gallery: { kicker: '04 / La galerie', title: 'Quarante planches.' },
  driver: {
    kicker: '05 / Le chauffeur',
    quote: 'Ici, je ne suis jamais pressé. La route montre son plus beau visage à celui qui *attend.*',
    role: 'Chauffeur · bâtisseur · photographe',
  },
  prints: { kicker: '06 / Tirages et fichiers', title: 'Rapportez une image *chez vous.*', lead: 'Chaque photo que je vends a été prise sur la route. Voyez l’aperçu avec son filigrane, achetez-la, et le fichier propre en pleine taille arrive par e-mail.' },
  steps: {
    kicker: '07 / Réservation',
    items: [
      { t: 'Créez un compte', d: 'Vérifiez votre e-mail une fois. Réservations et commandes de photos au même endroit.' },
      { t: 'Retenez votre place', d: 'Votre place est retenue 48 heures, le temps de régler l’acompte.' },
      { t: 'Confirmez', d: 'Acompte payé, place verrouillée. La liste de bagages arrive le jour même.' },
      { t: 'Départ à l’aube', d: 'Rendez-vous au bus, un café à la main. Personne ne court.' },
    ],
  },
  close: { title: 'La prochaine place est *pour vous.*' },
};
