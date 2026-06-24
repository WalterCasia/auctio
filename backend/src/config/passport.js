import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { env } from './env.js';
import { findOrCreateUser } from '../services/auth.service.js';

passport.use(
  new GoogleStrategy(
    {
      clientID: env.google.clientId,
      clientSecret: env.google.clientSecret,
      callbackURL: env.google.callbackUrl,
      scope: ['profile', 'email'],
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const googleProfile = {
          googleId: profile.id,
          email: profile.emails?.[0]?.value,
          name: profile.displayName,
          avatar: profile.photos?.[0]?.value ?? null,
        };

        if (!googleProfile.email) {
          return done(new Error('Google no retorno un email valido.'), null);
        }

        const user = await findOrCreateUser(googleProfile);
        return done(null, user);
      } catch (error) {
        return done(error, null);
      }
    }
  )
);

// Sin sesiones: usamos JWT puro. No se necesita serialize/deserialize.
export default passport;
