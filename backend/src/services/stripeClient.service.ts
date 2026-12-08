import { getStripe } from '../config/stripe.js';
import type Stripe from 'stripe';

export const retrieveSession = async (id: string) => {
  return getStripe().checkout.sessions.retrieve(id);
};

export const retrieveSubscription = async (id: string) => {
  return getStripe().subscriptions.retrieve(id);
};

export const constructEvent = (rawBody: any, sig: string, secret: string) => {
  return getStripe().webhooks.constructEvent(rawBody, sig, secret);
};
