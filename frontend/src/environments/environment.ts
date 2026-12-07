export const environment = {
  production: true,
  // Production: the backend serves this app, so the API is on the same domain
  apiUrl: '/api',
  stripePublicKey: 'pk_test_51T8u0h2FezLz3MJhEts9qLc1aWSwUlnASI6oFbyEvhLPiGjRMgaCZgCreV7f00skzKzc8hgidjmRGPJEyzBtzp8500R4QnjuhI',
  stripePrices: {
    starterMonthly: 'price_1T8v9R2FezLz3MJhGricPnUc',
    starterYearly: 'price_1T8u9H2FezLz3MJhmTHyqdll',
    proMonthly: 'price_1T8v4a2FezLz3MJhePAUu65C',
    proYearly: 'price_1T8v5Y2FezLz3MJhxNUdkcxh',
    enterpriseMonthly: 'price_1T8v682FezLz3MJhWQnkj7gt',
    enterpriseYearly: 'price_1T8v6r2FezLz3MJh9jZNHdbD',
  },
};