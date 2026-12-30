// UI texts (French). Every user-facing string of the mobile app lives here.
// Keys are shared with the zod schemas and auth error mapping of @kozo/shared.

export const fr = {
  "common.loading": "Chargement…",
  "common.genericError": "Une erreur est survenue. Réessayez dans un instant.",
  "common.signOut": "Se déconnecter",
  "common.retry": "Réessayer",

  "auth.errors.emailInvalid": "Saisissez une adresse e-mail valide.",
  "auth.errors.passwordRequired": "Saisissez votre mot de passe.",
  "auth.errors.totpInvalid": "Le code doit contenir 6 chiffres.",
  "auth.errors.invalidCredentials": "Adresse e-mail ou mot de passe incorrect.",
  "auth.errors.emailNotConfirmed":
    "Confirmez d'abord votre adresse e-mail avec le lien que vous avez reçu.",
  "auth.errors.tooManyRequests": "Trop de tentatives. Patientez quelques minutes.",
  "auth.errors.totpWrong": "Code incorrect ou expiré. Vérifiez l'heure du téléphone et réessayez.",

  "auth.fields.email": "Adresse e-mail",
  "auth.fields.password": "Mot de passe",
  "auth.fields.totpCode": "Code à 6 chiffres",

  "auth.signIn.title": "Connexion",
  "auth.signIn.description": "Votre centre de formation vous a créé un compte.",
  "auth.signIn.submit": "Se connecter",
  "auth.signIn.forgotPassword":
    "Mot de passe oublié ? Réinitialisez-le depuis le site web de votre centre.",

  "auth.mfaEnroll.title": "Double authentification",
  "auth.mfaEnroll.description":
    "Elle est obligatoire pour protéger vos données. Configurez-la une seule fois.",
  "auth.mfaEnroll.start": "Commencer",
  "auth.mfaEnroll.step1":
    "Installez une application d'authentification (Google Authenticator, Microsoft Authenticator…).",
  "auth.mfaEnroll.openApp": "Ouvrir l'application d'authentification",
  "auth.mfaEnroll.manualKey": "Ou saisissez cette clé dans l'application :",
  "auth.mfaEnroll.step3": "Puis saisissez le code à 6 chiffres affiché.",
  "auth.mfaEnroll.submit": "Activer",
  "auth.mfaEnroll.cannotOpen":
    "Aucune application d'authentification trouvée. Saisissez la clé manuellement.",

  "auth.mfaVerify.title": "Double authentification",
  "auth.mfaVerify.description": "Saisissez le code de votre application d'authentification.",
  "auth.mfaVerify.submit": "Valider",
  "auth.mfaVerify.lostDevice":
    "Téléphone perdu ? Contactez le support de Kozo pour réinitialiser votre double authentification.",

  "authenticator.enroll.explain":
    "L'application Kozo s'occupe de tout : pas d'autre application à installer, aucun code à recopier sur ce téléphone.",
  "authenticator.enroll.website":
    "Pour vous connecter au site web, l'application vous donnera un code à 6 chiffres (menu « Code de connexion »).",
  "authenticator.enroll.activate": "Activer avec l'application Kozo",
  "authenticator.enroll.useOther": "Utiliser une autre application d'authentification",
  "authenticator.enroll.backToKozo": "Revenir : utiliser l'application Kozo",
  "authenticator.verify.auto": "Vérification en cours…",
  "authenticator.code.title": "Code de connexion",
  "authenticator.code.description":
    "Saisissez ce code sur le site web de Kozo quand il vous demande la double authentification.",
  "authenticator.code.expires": "Nouveau code dans {seconds} s",
  "authenticator.code.never":
    "Ne communiquez jamais ce code, même à quelqu'un qui se présente comme votre centre ou Kozo.",
  "authenticator.code.none":
    "Cette application ne génère pas encore vos codes. Activez-la depuis l'écran d'accueil.",
  "authenticator.code.back": "Retour",
  "authenticator.home.showCode": "Code de connexion pour le site web",
  "authenticator.home.offer":
    "Recevez vos codes de connexion directement dans l'application Kozo, sans autre application.",
  "authenticator.home.activate": "Utiliser l'application Kozo pour mes codes",
  "authenticator.errors.storage":
    "Impossible d'enregistrer la clé sur ce téléphone. Utilisez une autre application d'authentification.",

  "home.schedule": "Mon emploi du temps",
  "home.scan": "Émarger",
  "home.profile": "Mon profil",

  "attendance.scan.title": "Émarger",
  "attendance.scan.description":
    "Scannez le QR code affiché par votre formateur, pendant les 15 premières minutes du cours.",
  "attendance.scan.permission":
    "Pour scanner le QR code, Kozo a besoin de l'appareil photo. Il ne sert qu'à lire le QR code : aucune photo n'est enregistrée.",
  "attendance.scan.allow": "Autoriser l'appareil photo",
  "attendance.scan.openSettings": "Ouvrir les réglages du téléphone",
  "attendance.scan.fallback":
    "Impossible de scanner ? Prévenez votre formateur : il peut vous marquer présent.",
  "attendance.scan.cameraLabel": "Appareil photo : visez le QR code d'émargement",
  "attendance.scan.aim": "Visez le QR code : la présence est envoyée toute seule.",
  "attendance.scan.sending": "Envoi de votre présence…",
  "attendance.scan.success": "Présence enregistrée",
  "attendance.scan.already": "Vous êtes déjà marqué présent",
  "attendance.scan.at": "Enregistrée à {time}.",
  "attendance.scan.again": "Scanner à nouveau",
  "attendance.scan.back": "Retour",
  "attendance.location.why":
    "Votre centre vérifie que vous êtes sur le campus. Kozo lira votre position une seule fois, au moment du scan, et ne garde jamais votre position exacte.",
  "attendance.location.allow": "Autoriser la localisation",
  "attendance.location.skip": "Continuer sans la localisation",
  "attendance.location.refused":
    "Localisation non autorisée : votre présence sera enregistrée avec la mention « position non vérifiée ». Vous pouvez l'autoriser dans les réglages du téléphone.",
  "attendance.geo.outOfZone":
    "Votre position semble hors du campus : votre présence est enregistrée et votre formateur en est informé.",
  "attendance.geo.unavailable":
    "Votre position n'a pas pu être vérifiée : votre présence est enregistrée et votre formateur en est informé.",
  "attendance.errors.notKozo": "Ce QR code n'est pas un QR code d'émargement Kozo.",
  "attendance.errors.invalid":
    "Ce QR code d'émargement n'est pas valide. Scannez celui affiché par votre formateur.",
  "attendance.errors.expired":
    "Ce QR code a expiré : il change toutes les 15 secondes. Scannez celui affiché maintenant.",
  "attendance.errors.notEnrolled": "Vous n'êtes pas inscrit à ce cours.",
  "attendance.errors.windowClosed":
    "L'émargement de ce cours n'est pas ouvert : il n'est possible que pendant les 15 premières minutes.",
  "attendance.errors.cancelled": "Ce cours est annulé.",
  "attendance.errors.network":
    "Votre présence n'a pas pu être envoyée. Vérifiez la connexion et réessayez.",

  "profile.title": "Mon profil",
  "profile.name": "Nom",
  "profile.noName": "Non renseigné",
  "profile.email": "Adresse e-mail",
  "profile.centres": "Mes centres et rôles",
  "profile.editOnWeb": "Pour modifier votre nom, utilisez « Mon profil » sur le site web de Kozo.",
  "profile.back": "Retour",

  "roles.direction": "Direction",
  "roles.pedagogique": "Responsable pédagogique",
  "roles.admin_staff": "Administratif",
  "roles.commercial": "Commercial",
  "roles.comptabilite": "Comptabilité",
  "roles.qualite": "Qualité",
  "roles.referent_handicap": "Référent handicap",
  "roles.formateur": "Formateur",
  "roles.apprenant": "Apprenant",
  "roles.entreprise_admin": "Entreprise — administrateur",
  "roles.entreprise_rh": "Entreprise — ressources humaines",
  "roles.entreprise_tuteur": "Entreprise — tuteur",
  "roles.entreprise_comptabilite": "Entreprise — comptabilité",
  "roles.financeur": "Financeur",

  "schedule.title": "Mon emploi du temps",
  "schedule.week": "Semaine du {start} au {end}",
  "schedule.previous": "Semaine précédente",
  "schedule.next": "Semaine suivante",
  "schedule.thisWeek": "Revenir à cette semaine",
  "schedule.today": "aujourd'hui",
  "schedule.empty": "Aucun cours prévu cette semaine.",
  "schedule.remote": "À distance",
  "schedule.join": "Rejoindre la visio",
  "schedule.cancelled": "Cours annulé",
  "schedule.youTeach": "vous animez",
  "schedule.trainer": "Avec {name}",
  "schedule.back": "Retour",

  "home.title": "Mes centres",
  "home.empty": "Votre centre ne vous a pas encore donné accès. Contactez-le si besoin.",
} as const;

export type MessageKey = keyof typeof fr;
