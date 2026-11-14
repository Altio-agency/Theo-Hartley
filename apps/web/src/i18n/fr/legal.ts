import type { Messages } from '../index';

// TEXTE MODÈLE. Chaque [champ entre crochets] doit être rempli, et l’ensemble relu par un professionnel de votre pays.
// Ce texte n’est pas un avis juridique et ne prétend pas respecter une loi particulière.
export const legal: Messages['legal'] = {
  notice: 'Texte modèle avec des [champs entre crochets]. Faites-le relire par un professionnel de votre pays avant le lancement.',
  version: 'Version {v} · [Date]',
  onThisPage: 'Sur cette page',
  other: 'Autres documents',
  names: {
    'terms-of-travel': 'Conditions de voyage',
    privacy: 'Politique de confidentialité',
    cookies: 'Politique de cookies',
    'terms-of-sale': 'Conditions de vente',
    accessibility: 'Déclaration d’accessibilité',
  },
  docs: {
    'terms-of-travel': {
      title: 'Conditions de *voyage.*',
      sections: [
        { h: 'Qui nous sommes', p: 'Ces conditions s’appliquent aux voyages organisés par [Nom de l’entreprise], [Forme juridique], immatriculée à [Adresse], [Numéro d’immatriculation]. Contact : [E-mail].' },
        { h: 'Réservation et acompte', p: 'Une place est retenue [48] heures après votre demande. Elle est confirmée à réception de l’acompte de [30] %. Le solde est dû [30] jours avant le départ.' },
        { h: 'Limite de réservation', p: 'Un compte peut détenir jusqu’à [3] réservations actives. Après [3] voyages terminés d’affilée, une pause de [3] mois s’applique avant la réservation suivante.' },
        { h: 'Annulation', p: 'Si vous annulez plus de [60] jours avant le départ, l’acompte est remboursé moins [frais]. Entre [60] et [30] jours, [pourcentage] % sont retenus. Si nous annulons un voyage, vous êtes remboursé intégralement.' },
        { h: 'Sécurité et décharge', p: 'Les voyageurs confirment avoir une assurance voyage valide et acceptent le briefing de sécurité donné au départ. [Texte de la décharge, relu localement.]' },
        { h: 'Votre propre véhicule', p: 'Les voyageurs qui suivent dans leur propre véhicule sont responsables du véhicule, de son assurance et de leur conduite. [Ajouter les exigences : permis, assurance, état.]' },
        { h: 'Réclamations', p: 'Dites-le-nous d’abord et nous essaierons d’arranger les choses. Si nous n’y parvenons pas, [organisme de règlement des litiges et adresse].' },
      ],
    },
    privacy: {
      title: 'Politique de *confidentialité.*',
      sections: [
        { h: 'Qui est responsable', p: '[Nom de l’entreprise], [Adresse], [E-mail], est responsable des données personnelles décrites ici.' },
        { h: 'Ce que nous collectons', p: 'Votre nom, e-mail, numéro de téléphone, nationalité, personne à prévenir et besoins alimentaires pour les réservations ; votre nom et e-mail pour les commandes de photos ; les messages que vous nous envoyez.' },
        { h: 'Pourquoi nous les utilisons', p: 'Pour gérer votre réservation, livrer vos photographies, répondre à vos messages et respecter nos obligations légales. Nous ne vendons pas de données personnelles et ne conservons pas de numéros de carte.' },
        { h: 'Combien de temps nous les conservons', p: 'Réservations et commandes : [durée] comme l’exige la loi. Messages : [durée]. Vous pouvez demander une suppression plus tôt lorsque la loi le permet.' },
        { h: 'Vos droits', p: 'Vous pouvez demander à voir, corriger, exporter ou supprimer vos données, ou retirer un consentement, depuis la page de demande de données. Nous répondons sous [30] jours.' },
        { h: 'Qui les reçoit', p: '[Liste des prestataires : envoi d’e-mails, hébergement, paiement]. Transferts de données hors de votre pays : [décrire les garanties].' },
      ],
    },
    cookies: {
      title: 'Politique de *cookies.*',
      sections: [
        { h: 'Ce que nous utilisons', p: 'Les cookies nécessaires vous gardent connecté, mémorisent votre langue, votre devise et votre thème, ainsi que votre choix de cookies. Ils ne peuvent pas être désactivés.' },
        { h: 'Cookies facultatifs', p: 'Les cookies de statistiques sont désactivés par défaut. Ils ne sont chargés que si vous les acceptez dans les préférences de cookies.' },
        { h: 'Changer d’avis', p: 'Ouvrez les préférences de cookies depuis le pied de page à tout moment pour modifier votre choix.' },
        { h: 'Tiers', p: '[Liste des services tiers qui déposent des cookies, ou écrire : aucun.]' },
      ],
    },
    'terms-of-sale': {
      title: 'Conditions de *vente.*',
      sections: [
        { h: 'Ce que vous achetez', p: 'Des photographies numériques sous licence personnelle ou commerciale. Le texte de la licence s’affiche avant l’achat et de nouveau sur votre reçu.' },
        { h: 'Prix et paiement', p: 'Les prix incluent les taxes lorsqu’elles s’appliquent. Le paiement se fait par virement bancaire. Vos fichiers sont livrés après réception du paiement.' },
        { h: 'Livraison', p: 'Nous envoyons par e-mail un lien privé valable [14] jours pour [5] téléchargements au plus. Si un lien expire, écrivez-nous et nous vous en enverrons un nouveau.' },
        { h: 'Remboursements', p: '[Décrire votre politique de remboursement pour les biens numériques, y compris le droit de rétractation et sa fin.]' },
      ],
    },
    accessibility: {
      title: 'Déclaration d’*accessibilité.*',
      sections: [
        { h: 'Notre objectif', p: 'Nous voulons que ce site soit utilisable par tous, avec une structure claire, des contrastes lisibles, un accès au clavier et des textes alternatifs pour les images.' },
        { h: 'Limites connues', p: '[Lister les lacunes connues et la date prévue de correction, ou écrire : aucune connue à la date ci-dessous.]' },
        { h: 'Dites-le-nous', p: 'Si vous rencontrez un obstacle, écrivez à [E-mail] ou envoyez-nous un message sur WhatsApp et nous vous aiderons ou le corrigerons.' },
      ],
    },
  },
};
