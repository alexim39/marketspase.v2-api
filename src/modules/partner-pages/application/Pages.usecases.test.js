import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GetPublicLandingUseCase } from './Pages.usecases.js';

const fakePartners = (doc) => {
  const calls = [];
  return {
    calls,
    findOneAndUpdate(filter, update, options) {
      calls.push({ filter, update, options });
      const result = doc
        ? { ...doc, visits: Number(doc.visits ?? 0) + Number(update?.$inc?.visits ?? 0) }
        : null;
      return {
        select() { return this; },
        lean() { return Promise.resolve(result); },
      };
    },
  };
};

const fakeStores = (store = null) => ({
  findOne() {
    return {
      select() { return this; },
      lean() { return Promise.resolve(store); },
    };
  },
});

describe('GetPublicLandingUseCase', () => {
  it('counts each public page read and returns the new total', async () => {
    const partners = fakePartners({
      _id: '507f1f77bcf86cd799439011',
      username: 'aimenwo',
      name: 'Aimen',
      surname: 'Wo',
      visits: 4,
      headline: 'Build with me',
    });
    const usecase = new GetPublicLandingUseCase({ partners, stores: fakeStores() });

    const page = await usecase.execute({ username: 'aimenwo' });

    assert.equal(page.visits, 5);
    assert.equal(page.username, 'aimenwo');
    assert.equal(partners.calls.length, 1);
    assert.deepEqual(partners.calls[0].update, { $inc: { visits: 1 } });
    assert.deepEqual(partners.calls[0].options, { new: true });
  });

  it('returns not found without publishing a visit when the page is missing', async () => {
    const partners = fakePartners(null);
    const usecase = new GetPublicLandingUseCase({ partners, stores: fakeStores() });

    await assert.rejects(() => usecase.execute({ username: 'missing' }), /Page not found/);
    assert.equal(partners.calls.length, 1);
    assert.deepEqual(partners.calls[0].update, { $inc: { visits: 1 } });
  });

  it('rejects an invalid handle before touching the database', async () => {
    const partners = fakePartners({});
    const usecase = new GetPublicLandingUseCase({ partners, stores: fakeStores() });

    await assert.rejects(() => usecase.execute({ username: 'bad handle!' }), /Invalid page/);
    assert.equal(partners.calls.length, 0);
  });
});
