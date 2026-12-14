import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { buildStoreRouter } from './Store.routes.js';
import { errorMiddleware } from '../../../shared/http/errorMiddleware.js';

const partnerId = '507f1f77bcf86cd799439011';
const productId = '507f1f77bcf86cd799439013';
const leadId = '507f1f77bcf86cd799439014';
const reviewId = '507f1f77bcf86cd799439015';
const questionId = '507f1f77bcf86cd799439016';

let event = null;
let communication = null;
let review = null;
let replyBody = null;
let question = null;
let questionUpdate = null;

const auth = (req, _res, next) => {
  req.auth = { partnerId };
  next();
};

const app = express();
app.use(express.json());
app.use('/v1/stores', buildStoreRouter({
  auth,
  audit: async () => null,
  analytics: {
    searchProducts: async (query) => ({
      data: [{
        id: productId,
        name: 'Liven Coffee',
        retailPrice: 18000,
        store: { slug: 'ada', name: 'Ada Store' },
        q: query.q,
      }],
      meta: { count: 1, hasMore: false, nextCursor: null },
    }),
    recordEvent: async (body) => { event = body; return { recorded: true }; },
    productCategories: async () => ['Apparel', 'Wellness tech'],
    getPartnerAnalytics: async () => ({
      days: 30,
      visits: 12,
      productViews: 30,
      paidOrders: 2,
      grossSales: 36000,
      earnings: 9000,
      conversion: 16.7,
      repeatRate: 50,
      tasks: { pendingFulfilment: 1, lowStock: 0, abandonedCheckouts: 2 },
      topProducts: [],
      currency: 'NGN',
    }),
  },
  reviews: {
    listForProduct: async () => ({
      ratingAvg: 4.5,
      ratingCount: 2,
      reviews: [{ id: 'review-1', rating: 5, customerName: 'Ada O.' }],
    }),
    createForOrder: async (reference, token, body) => {
      if (token !== 'token-1') {
        const error = new Error('Order not found');
        error.statusCode = 404;
        throw error;
      }
      review = { reference, ...body };
      return { id: 'review-2', ...body };
    },
    listForPartner: async () => ([]),
    replyForPartner: async (_partner, id, body) => {
      replyBody = { id, ...body };
      return { id, partnerReply: body.body ? { body: body.body, repliedAt: new Date().toISOString() } : null };
    },
  },
  questions: {
    listForProduct: async () => ([{
      id: questionId,
      question: 'Is the coffee strong?',
      answer: 'Yes, it is a dark roast.',
      status: 'answered',
    }]),
    ask: async (slug, id, body) => {
      question = { slug, productId: id, ...body };
      return { id: 'question-2', ...body, status: 'pending' };
    },
    listForPartner: async () => ([]),
    updateForPartner: async (_partner, id, body) => {
      questionUpdate = { id, ...body };
      return { id, ...body, status: body.status ?? (body.answer ? 'answered' : 'pending') };
    },
  },
  customerLeads: {
    recordCommunication: async (_partner, id, body) => {
      communication = { id, ...body };
      return { id, communications: [{ ...body, at: new Date().toISOString() }] };
    },
  },
  repo: {},
  orderRepo: {},
}));
app.use(errorMiddleware);

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const request = async (path, method = 'GET', body, headers = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() };
};

describe('store marketplace routes', () => {
  it('searches products across stores', async () => {
    const result = await request('/v1/stores/products/search?q=coffee');
    assert.equal(result.status, 200);
    assert.equal(result.body.data[0].name, 'Liven Coffee');
    assert.equal(result.body.data[0].q, 'coffee');
  });

  it('lists the categories available in the marketplace', async () => {
    const result = await request('/v1/stores/products/categories');
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data, ['Apparel', 'Wellness tech']);
  });

  it('records a privacy-light storefront event', async () => {
    const result = await request('/v1/stores/analytics/events', 'POST', {
      type: 'product_view',
      slug: 'ada',
      productId,
      sessionKey: 'session-123',
    });
    assert.equal(result.status, 200);
    assert.equal(event.type, 'product_view');
  });

  it('returns approved product reviews', async () => {
    const result = await request(`/v1/stores/ada/products/${productId}/reviews`);
    assert.equal(result.status, 200);
    assert.equal(result.body.data.ratingCount, 2);
  });

  it('publishes a partner reply to a review', async () => {
    const result = await request(`/v1/stores/me/reviews/${reviewId}/reply`, 'PATCH', {
      body: 'Thank you for the kind words!',
    });
    assert.equal(result.status, 200);
    assert.equal(replyBody.id, reviewId);
    assert.match(result.body.data.partnerReply.body, /Thank you/);
  });

  it('lists and accepts product questions', async () => {
    const listed = await request(`/v1/stores/ada/products/${productId}/questions`);
    const asked = await request(`/v1/stores/ada/products/${productId}/questions`, 'POST', {
      customerName: 'Ada Obi',
      customerEmail: 'ada@example.com',
      question: 'Do you deliver to Abuja?',
    });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data[0].status, 'answered');
    assert.equal(asked.status, 200);
    assert.equal(question.question, 'Do you deliver to Abuja?');
  });

  it('lets a partner answer a product question', async () => {
    const result = await request(`/v1/stores/me/questions/${questionId}`, 'PATCH', {
      answer: 'Yes, we deliver nationwide.',
    });
    assert.equal(result.status, 200);
    assert.equal(questionUpdate.id, questionId);
    assert.equal(result.body.data.status, 'answered');
  });

  it('creates a review with the order token', async () => {
    const result = await request('/v1/stores/orders/MS-TEST-ORDER-1/reviews', 'POST', {
      storeProductId: productId,
      rating: 5,
      title: 'Great',
      body: 'Exactly as described',
    }, { 'x-order-token': 'token-1' });
    assert.equal(result.status, 200);
    assert.equal(review.rating, 5);
  });

  it('returns partner analytics', async () => {
    const result = await request('/v1/stores/me/analytics?days=30');
    assert.equal(result.status, 200);
    assert.equal(result.body.data.visits, 12);
  });

  it('logs a customer conversation', async () => {
    const result = await request(`/v1/stores/me/customer-leads/${leadId}/communications`, 'POST', {
      channel: 'whatsapp',
      outcome: 'interested',
      note: 'Wants the large size',
    });
    assert.equal(result.status, 200);
    assert.equal(communication.outcome, 'interested');
  });
});
