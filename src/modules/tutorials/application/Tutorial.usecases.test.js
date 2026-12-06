import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CreateTutorialUseCase, UpdateTutorialUseCase } from './Tutorial.usecases.js';

const lastOrderChain = (value) => ({
  sort: () => lastOrderChain(value),
  select: () => lastOrderChain(value),
  lean: async () => value,
});

const createRepo = ({ last = null } = {}) => ({
  findOne: () => lastOrderChain(last),
  create: async (data) => ({
    ...data,
    _id: '507f1f77bcf86cd799439011',
    toObject() { return { ...this }; },
  }),
});

describe('tutorial sequencing', () => {
  it('appends a new tutorial after the last one in the same area', async () => {
    const repo = createRepo({ last: { order: 4 } });
    const useCase = new CreateTutorialUseCase({ tutorials: repo });

    const { tutorial } = await useCase.execute({
      url: 'https://youtu.be/abcdefghijk',
      title: 'Lesson five',
      area: 'Start',
    });

    assert.equal(tutorial.order, 5);
  });

  it('starts a new area at one', async () => {
    const repo = createRepo({ last: null });
    const useCase = new CreateTutorialUseCase({ tutorials: repo });

    const { tutorial } = await useCase.execute({
      url: 'https://youtu.be/abcdefghijk',
      title: 'First wallet lesson',
      area: 'Wallet',
    });

    assert.equal(tutorial.order, 1);
  });

  it('honours an explicit order', async () => {
    const repo = createRepo({ last: { order: 9 } });
    const useCase = new CreateTutorialUseCase({ tutorials: repo });

    const { tutorial } = await useCase.execute({
      url: 'https://youtu.be/abcdefghijk',
      title: 'Placed lesson',
      area: 'Start',
      order: 3,
    });

    assert.equal(tutorial.order, 3);
  });

  it('honours an explicit zero order', async () => {
    const repo = createRepo({ last: { order: 9 } });
    const useCase = new CreateTutorialUseCase({ tutorials: repo });

    const { tutorial } = await useCase.execute({
      url: 'https://youtu.be/abcdefghijk',
      title: 'Pinned lesson',
      area: 'Start',
      order: 0,
    });

    assert.equal(tutorial.order, 0);
  });

  it('updates an explicit order without moving area', async () => {
    const doc = {
      area: 'Start',
      order: 2,
      save: async () => undefined,
    };
    const repo = {
      findById: async () => doc,
      findOne: () => lastOrderChain({ order: 6 }),
    };
    const useCase = new UpdateTutorialUseCase({ tutorials: repo });

    await useCase.execute({ tutorialId: '507f1f77bcf86cd799439011', patch: { order: 0 } });

    assert.equal(doc.area, 'Start');
    assert.equal(doc.order, 0);
  });

  it('appends to the new area when a tutorial moves area', async () => {
    const doc = {
      area: 'Start',
      order: 2,
      save: async () => undefined,
    };
    const repo = {
      findById: async () => doc,
      findOne: () => lastOrderChain({ order: 6 }),
    };
    const useCase = new UpdateTutorialUseCase({ tutorials: repo });

    await useCase.execute({ tutorialId: '507f1f77bcf86cd799439011', patch: { area: 'Wallet' } });

    assert.equal(doc.area, 'Wallet');
    assert.equal(doc.order, 7);
  });
});
