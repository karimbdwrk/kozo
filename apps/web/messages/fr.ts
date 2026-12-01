// UI texts (French). Every user-facing string of the web app lives here.
// Keys are shared with the zod schemas of @kozo/shared (error messages are keys).

export const fr = {
  "app.name": "Kozo",
  "common.loading": "Chargement…",
  "common.genericError": "Une erreur est survenue. Réessayez dans un instant.",
  "common.signOut": "Se déconnecter",
  "common.backToSignIn": "Retour à la connexion",
  "common.forbidden": "Vous n'avez pas les droits nécessaires pour cette action.",

  "nav.label": "Navigation du centre",
  "nav.dashboard": "Tableau de bord",
  "nav.campuses": "Campus",

  "auth.errors.emailInvalid": "Saisissez une adresse e-mail valide.",
  "auth.errors.passwordRequired": "Saisissez votre mot de passe.",
  "auth.errors.passwordTooShort": "Le mot de passe doit contenir au moins 12 caractères.",
  "auth.errors.passwordTooLong": "Le mot de passe ne doit pas dépasser 72 caractères.",
  "auth.errors.passwordsDoNotMatch": "Les deux mots de passe ne correspondent pas.",
  "auth.errors.nameRequired": "Ce champ est obligatoire.",
  "auth.errors.nameTooLong": "100 caractères maximum.",
  "auth.errors.totpInvalid": "Le code doit contenir 6 chiffres.",
  "auth.errors.invalidCredentials": "Adresse e-mail ou mot de passe incorrect.",
  "auth.errors.emailNotConfirmed":
    "Confirmez d'abord votre adresse e-mail avec le lien que nous vous avons envoyé.",
  "auth.errors.tooManyRequests":
    "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
  "auth.errors.totpWrong":
    "Code incorrect ou expiré. Vérifiez l'heure de votre téléphone et réessayez.",
  "auth.errors.weakPassword": "Ce mot de passe est trop faible. Choisissez-en un autre.",
  "auth.errors.samePassword": "Choisissez un mot de passe différent de l'actuel.",
  "auth.errors.linkInvalid": "Ce lien est invalide ou a expiré. Demandez-en un nouveau.",

  "auth.fields.email": "Adresse e-mail",
  "auth.fields.password": "Mot de passe",
  "auth.fields.newPassword": "Nouveau mot de passe",
  "auth.fields.confirmPassword": "Confirmez le mot de passe",
  "auth.fields.firstName": "Prénom",
  "auth.fields.lastName": "Nom",
  "auth.fields.totpCode": "Code à 6 chiffres",
  "auth.fields.passwordHint": "12 caractères minimum.",

  "auth.signIn.title": "Connexion",
  "auth.signIn.description": "Connectez-vous à votre espace.",
  "auth.signIn.submit": "Se connecter",
  "auth.signIn.forgotPassword": "Mot de passe oublié ?",
  "auth.signIn.noAccount": "Vous créez votre centre de formation ?",
  "auth.signIn.signUpLink": "Créer un compte",

  "auth.signUp.title": "Créer votre compte",
  "auth.signUp.description":
    "Pour les responsables de centre. Les apprenants et formateurs sont invités par leur centre.",
  "auth.signUp.submit": "Créer mon compte",
  "auth.signUp.hasAccount": "Déjà un compte ?",
  "auth.signUp.signInLink": "Se connecter",

  "auth.checkEmail.title": "Vérifiez votre boîte mail",
  "auth.checkEmail.description":
    "Si cette adresse peut être utilisée, vous allez recevoir un lien. Ouvrez-le depuis ce navigateur pour continuer.",

  "auth.forgotPassword.title": "Mot de passe oublié",
  "auth.forgotPassword.description":
    "Saisissez votre adresse : nous vous enverrons un lien pour choisir un nouveau mot de passe.",
  "auth.forgotPassword.submit": "Envoyer le lien",

  "auth.setPassword.title": "Choisir un mot de passe",
  "auth.setPassword.description": "Choisissez le mot de passe de votre compte.",
  "auth.setPassword.submit": "Enregistrer",

  "auth.mfaEnroll.title": "Activer la double authentification",
  "auth.mfaEnroll.description":
    "La double authentification est obligatoire. Elle protège les données de votre centre et de vos apprenants.",
  "auth.mfaEnroll.start": "Commencer",
  "auth.mfaEnroll.step1":
    "Installez une application d'authentification (Google Authenticator, Microsoft Authenticator, 1Password…).",
  "auth.mfaEnroll.step2": "Scannez ce QR code avec l'application.",
  "auth.mfaEnroll.manualKey": "Ou saisissez cette clé manuellement :",
  "auth.mfaEnroll.step3": "Saisissez le code à 6 chiffres affiché par l'application.",
  "auth.mfaEnroll.qrAlt": "QR code de configuration de la double authentification",
  "auth.mfaEnroll.submit": "Activer",

  "auth.mfaVerify.title": "Double authentification",
  "auth.mfaVerify.description":
    "Saisissez le code à 6 chiffres de votre application d'authentification.",
  "auth.mfaVerify.submit": "Valider",
  "auth.mfaVerify.lostDevice":
    "Téléphone perdu ? Contactez le support de Kozo pour réinitialiser votre double authentification.",

  "auth.error.title": "Lien invalide",

  "onboarding.title": "Créer votre centre de formation",
  "onboarding.description":
    "Votre centre est l'espace où vous gérerez vos formations, vos formateurs et vos apprenants.",
  "onboarding.fields.name": "Nom du centre",
  "onboarding.fields.slug": "Adresse de votre espace",
  "onboarding.fields.slugHint": "Lettres minuscules, chiffres et tirets. Exemple : centre-lyon",
  "onboarding.submit": "Créer mon centre",
  "onboarding.errors.centreNameInvalid": "Le nom doit contenir entre 2 et 200 caractères.",
  "onboarding.errors.slugInvalid":
    "Entre 3 et 50 caractères : lettres minuscules, chiffres et tirets (ni au début ni à la fin).",
  "onboarding.errors.slugTaken": "Cette adresse est déjà prise. Choisissez-en une autre.",
  "onboarding.errors.slugReserved": "Cette adresse est réservée. Choisissez-en une autre.",
  "onboarding.errors.quotaReached":
    "Votre abonnement ne permet pas d'ajouter un autre centre. Ajoutez un centre à votre abonnement pour continuer.",
  "onboarding.errors.emailNotConfirmed": "Confirmez d'abord votre adresse e-mail.",

  "home.chooseCentre": "Choisissez un centre",

  "dashboard.title": "Tableau de bord",
  "dashboard.empty": "Les modules de votre centre apparaîtront ici.",
  "dashboard.notFound": "Ce centre n'existe pas ou vous n'y avez pas accès.",

  "campuses.list.title": "Campus",
  "campuses.list.description":
    "Les adresses de votre centre. Chaque campus accueille des salles et sert de zone pour l'émargement géolocalisé.",
  "campuses.list.empty": "Aucun campus pour l'instant. Ajoutez l'adresse de votre centre.",
  "campuses.list.archivedBadge": "(archivé)",
  "campuses.list.noPosition":
    "Position GPS non renseignée : l'émargement géolocalisé ne fonctionnera pas sur ce campus.",
  "campuses.new.title": "Ajouter un campus",
  "campuses.edit.title": "Modifier le campus",
  "campuses.sections.address": "Adresse",
  "campuses.sections.attendance": "Zone d'émargement",
  "campuses.sections.attendanceHint":
    "Position du campus et rayon dans lequel un apprenant peut émarger, si votre centre active la géolocalisation. La position est calculée depuis l'adresse ; vous pouvez la corriger.",
  "campuses.fields.name": "Nom du campus",
  "campuses.fields.nameHint": "Exemple : Campus Lyon Part-Dieu",
  "campuses.fields.addressLine1": "Adresse",
  "campuses.fields.addressLine2": "Complément d'adresse (facultatif)",
  "campuses.fields.postalCode": "Code postal",
  "campuses.fields.city": "Ville",
  "campuses.fields.siret": "SIRET (facultatif)",
  "campuses.fields.siretHint": "14 chiffres. Il commence par le SIREN de votre centre.",
  "campuses.fields.latitude": "Latitude",
  "campuses.fields.longitude": "Longitude",
  "campuses.fields.attendanceRadius": "Rayon d'émargement (mètres)",
  "campuses.fields.attendanceRadiusHint": "Entre 50 et 5000 mètres. 200 mètres par défaut.",
  "campuses.address.hint": "Commencez à taper, puis choisissez l'adresse dans la liste.",
  "campuses.address.unavailable":
    "Suggestions d'adresses indisponibles pour le moment : saisissez l'adresse complète.",
  "campuses.address.suggestions": "Adresses suggérées",
  "campuses.actions.add": "Ajouter un campus",
  "campuses.actions.create": "Créer le campus",
  "campuses.actions.save": "Enregistrer",
  "campuses.actions.edit": "Modifier",
  "campuses.actions.rooms": "Salles",
  "campuses.actions.archive": "Archiver",
  "campuses.actions.restore": "Réactiver",
  "campuses.actions.locate": "Calculer la position depuis l'adresse",
  "campuses.errors.nameInvalid": "Le nom doit contenir entre 1 et 120 caractères.",
  "campuses.errors.nameTaken": "Un autre campus actif porte déjà ce nom.",
  "campuses.errors.restoreNameTaken":
    "Impossible de réactiver ce campus : un campus actif porte déjà le même nom.",
  "campuses.errors.addressInvalid": "Saisissez l'adresse (200 caractères maximum).",
  "campuses.errors.addressLine2TooLong": "200 caractères maximum.",
  "campuses.errors.addressIncomplete": "Renseignez d'abord l'adresse, le code postal et la ville.",
  "campuses.errors.postalCodeInvalid": "Le code postal doit contenir 5 chiffres.",
  "campuses.errors.cityInvalid": "Saisissez la ville (120 caractères maximum).",
  "campuses.errors.siretInvalid": "Ce numéro SIRET n'est pas valide. Vérifiez les 14 chiffres.",
  "campuses.errors.siretTaken": "Un autre campus de votre centre utilise déjà ce SIRET.",
  "campuses.errors.siretSirenMismatch": "Ce SIRET ne commence pas par le SIREN de votre centre.",
  "campuses.errors.radiusInvalid": "Le rayon doit être compris entre 50 et 5000 mètres.",
  "campuses.errors.latitudeInvalid": "La latitude doit être comprise entre -90 et 90.",
  "campuses.errors.longitudeInvalid": "La longitude doit être comprise entre -180 et 180.",
  "campuses.errors.positionIncomplete":
    "Renseignez la latitude et la longitude, ou aucune des deux.",
  "campuses.errors.positionNotFound":
    "Adresse introuvable. Vérifiez-la, ou saisissez la position à la main.",
  "campuses.errors.notFound": "Ce campus n'existe pas ou a été archivé.",
  "rooms.list.title": "Salles — {campus}",
  "rooms.list.back": "← Retour aux campus",
  "rooms.list.empty": "Aucune salle sur ce campus pour l'instant.",
  "rooms.list.archivedBadge": "(archivée)",
  "rooms.list.capacity": "{count} places",
  "rooms.list.accessible": "Accessible PMR",
  "rooms.list.campusArchived":
    "Ce campus est archivé : vous ne pouvez plus y ajouter de salle. Réactivez-le pour en ajouter.",
  "rooms.new.title": "Ajouter une salle — {campus}",
  "rooms.edit.title": "Modifier la salle",
  "rooms.fields.name": "Nom de la salle",
  "rooms.fields.nameHint": "Exemple : Salle 101, Atelier, Amphithéâtre",
  "rooms.fields.capacity": "Capacité (facultatif)",
  "rooms.fields.capacityHint": "Nombre de places, entre 1 et 1000.",
  "rooms.fields.isAccessible": "Accessible aux personnes à mobilité réduite (PMR)",
  "rooms.fields.isAccessibleHint":
    "Aide le référent handicap à choisir une salle adaptée. Déclaratif : à vérifier par le centre.",
  "rooms.actions.add": "Ajouter une salle",
  "rooms.actions.create": "Créer la salle",
  "rooms.actions.save": "Enregistrer",
  "rooms.actions.edit": "Modifier",
  "rooms.actions.archive": "Archiver",
  "rooms.actions.restore": "Réactiver",
  "rooms.errors.nameInvalid": "Le nom doit contenir entre 1 et 80 caractères.",
  "rooms.errors.nameTaken": "Une autre salle active de ce campus porte déjà ce nom.",
  "rooms.errors.restoreNameTaken":
    "Impossible de réactiver cette salle : une salle active du campus porte déjà le même nom.",
  "rooms.errors.capacityInvalid": "La capacité doit être un nombre entier entre 1 et 1000.",
  "rooms.errors.campusArchived": "Ce campus est archivé : impossible d'y ajouter une salle.",
  "rooms.errors.notFound": "Cette salle n'existe pas ou a été archivée.",
} as const;

export type MessageKey = keyof typeof fr;
