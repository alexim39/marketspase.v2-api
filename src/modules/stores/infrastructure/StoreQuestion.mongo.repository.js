import { NotFoundException, ValidationException } from '../../../shared/domain/AppError.js';
import {
  StoreModel,
  StoreProductModel,
  StoreQuestionModel,
} from './Store.models.js';

const hasId = (value) => /^[a-fA-F0-9]{24}$/.test(String(value ?? ''));
const text = (value, max) => String(value ?? '').trim().slice(0, max);

const customerLabel = (name) => {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Shopper';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].slice(0, 1).toUpperCase()}.`;
};

const publicQuestion = (row) => ({
  id: String(row._id),
  productId: String(row.storeProductId),
  productName: row.productName ?? '',
  productImage: row.productImage ?? '',
  customerName: row.customerName || 'Shopper',
  question: row.question ?? '',
  answer: row.answer ?? '',
  status: row.status ?? 'pending',
  createdAt: row.createdAt ?? null,
  answeredAt: row.answeredAt ?? null,
});

const partnerQuestion = (row) => ({
  ...publicQuestion(row),
  customerEmail: row.customerEmail ?? '',
});

export class StoreQuestionRepository {
  async listForProduct(slug, productId, { limit = 20 } = {}) {
    if (!hasId(productId)) throw new NotFoundException('Product not found');
    const store = await StoreModel.findOne({ slug: text(slug, 80).toLowerCase(), status: 'published' })
      .select('_id')
      .lean();
    if (!store) throw new NotFoundException('Store not found');
    const product = await StoreProductModel.findOne({
      _id: productId,
      storeId: store._id,
      status: 'published',
    }).select('_id').lean();
    if (!product) throw new NotFoundException('Product not found');
    const rows = await StoreQuestionModel.find({
      storeProductId: product._id,
      status: 'answered',
    })
      .sort({ answeredAt: -1, createdAt: -1 })
      .limit(Math.min(Math.max(Number(limit) || 20, 1), 50))
      .lean();
    return rows.map(publicQuestion);
  }

  async ask(slug, productId, { customerName = '', customerEmail = '', question } = {}) {
    if (!hasId(productId)) throw new ValidationException('Choose a product to ask about');
    const store = await StoreModel.findOne({ slug: text(slug, 80).toLowerCase(), status: 'published' })
      .select('_id partnerId')
      .lean();
    if (!store) throw new NotFoundException('Store not found');
    const product = await StoreProductModel.findOne({
      _id: productId,
      storeId: store._id,
      status: 'published',
    }).select('_id name image images').lean();
    if (!product) throw new NotFoundException('Product not found');
    const cleanQuestion = text(question, 500);
    if (cleanQuestion.length < 5) throw new ValidationException('Write a question of at least 5 characters');
    const row = await StoreQuestionModel.create({
      storeId: store._id,
      partnerId: store.partnerId,
      storeProductId: product._id,
      productName: product.name ?? '',
      productImage: product.image || (product.images ?? [])[0] || '',
      customerName: customerLabel(customerName),
      customerEmail: text(customerEmail, 254).toLowerCase(),
      question: cleanQuestion,
      status: 'pending',
    });
    return publicQuestion(row.toObject());
  }

  async listForPartner(partnerId, { status = null, limit = 100 } = {}) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    const filter = { partnerId };
    if (status && ['pending', 'answered', 'hidden'].includes(status)) filter.status = status;
    const rows = await StoreQuestionModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(Number(limit) || 100, 1), 200))
      .lean();
    const priority = { pending: 0, answered: 1, hidden: 2 };
    return rows
      .sort((left, right) => (
        (priority[left.status] ?? 9) - (priority[right.status] ?? 9)
        || new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      ))
      .map(partnerQuestion);
  }

  async updateForPartner(partnerId, questionId, { answer, status } = {}) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    if (!hasId(questionId)) throw new ValidationException('Invalid question');
    const update = { $set: {} };
    if (answer !== undefined) {
      const clean = text(answer, 1000);
      update.$set.answer = clean;
      update.$set.status = clean ? 'answered' : 'pending';
      update.$set.answeredAt = clean ? new Date() : null;
      update.$set.answeredBy = clean ? partnerId : null;
    }
    if (status !== undefined) {
      if (!['pending', 'answered', 'hidden'].includes(status)) {
        throw new ValidationException('Invalid question status');
      }
      update.$set.status = status;
      if (status === 'answered' && !update.$set.answer) {
        throw new ValidationException('Write an answer before publishing');
      }
      if (status === 'pending' && update.$set.answer === undefined) {
        update.$set.answer = '';
        update.$set.answeredAt = null;
        update.$set.answeredBy = null;
      }
    }
    if (Object.keys(update.$set).length === 0) {
      throw new ValidationException('Nothing to update');
    }
    const row = await StoreQuestionModel.findOneAndUpdate(
      { _id: questionId, partnerId },
      update,
      { new: true },
    ).lean();
    if (!row) throw new NotFoundException('Question not found');
    return partnerQuestion(row);
  }
}
