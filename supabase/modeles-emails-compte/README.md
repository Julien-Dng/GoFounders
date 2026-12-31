# E-mails de compte (Supabase Auth)

Code de confirmation à l'inscription, mot de passe oublié, changement d'email : envoyés par Supabase Auth, avec Resend
comme serveur d'envoi. Sans serveur d'envoi à soi, Supabase n'écrit qu'aux membres de l'équipe du projet (2 e-mails par
heure) : à régler avant d'ouvrir les inscriptions.

## Adresses

| Adresse | Rôle | À créer |
|---|---|---|
| `support@foundeel.com` | Reçoit les messages (affichée sur le site) | Oui, dans Cloudflare Email Routing |
| `noreply@foundeel.com` | Expéditeur des e-mails automatiques | Non : il suffit que le domaine soit vérifié dans Resend |

## Réglages, dans l'ordre

1. **Resend** : ajouter et vérifier le domaine `foundeel.com`, puis créer une clé d'API limitée à l'envoi.
2. **Supabase > Authentication > Emails > SMTP Settings** : activer, puis
   - expéditeur `noreply@foundeel.com`, nom `Foundeel` ;
   - hôte `smtp.resend.com`, port `465`, utilisateur `resend`, mot de passe : la clé d'API Resend.
3. **Supabase > Authentication > Emails > Templates** : coller le contenu de chaque fichier.

   | Modèle Supabase | Objet | Fichier |
   |---|---|---|
   | Confirm signup | Votre code de confirmation Foundeel | `confirmation-inscription.html` |
   | Reset password | Choisissez un nouveau mot de passe | `mot-de-passe-oublie.html` |
   | Change email address | Confirmez votre nouvel email | `changement-email.html` |

4. **Supabase > Authentication > Sign In / Providers > Email** : « Confirm email » activé (sinon, aucun code n'est demandé).
5. **Supabase > Authentication > Rate Limits** : 30 e-mails par heure au départ ; à augmenter avant une campagne.

`{{ .Token }}` est le code, `{{ .ConfirmationURL }}` le lien : ne pas les modifier.
