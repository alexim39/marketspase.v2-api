import 'dotenv/config';
import mongoose from 'mongoose';
import { TrainingCourseModel, TrainingLessonModel } from '../src/modules/training/infrastructure/Training.models.js';
import { MongoAuditStore } from '../src/modules/audit/infrastructure/Audit.store.js';
import { ACADEMY_COURSES } from './data/academy-hybrid-courses.js';

/**
 * Rebuild the Academy around the hybrid product + drop-shipping + network model.
 *
 * The four rank courses are updated in place by milestone so course ids,
 * lesson ids and member progress survive. New electives are created once and
 * then updated in place. Surplus lessons are archived, never deleted, so a
 * member's completed-lesson history is not silently removed.
 */

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.ab5nviz.mongodb.net/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`;

await mongoose.connect(uri);
const database = mongoose.connection.name;
const admin = await mongoose.connection.db.collection('partners').findOne({ role: 'admin' });
if (!admin) {
  throw new Error('No admin account found - create the admin user before seeding the Academy');
}

const now = new Date();
const audit = new MongoAuditStore();
const summary = [];

const youtube = (lesson) => ({
  youtubeId: lesson.video.id,
  youtubeUrl: `https://www.youtube.com/watch?v=${lesson.video.id}`,
  thumbnailUrl: `https://i.ytimg.com/vi/${lesson.video.id}/hqdefault.jpg`,
});

const findCourse = async (course) => {
  if (course.milestone) {
    return TrainingCourseModel.findOne({ milestone: course.milestone }).sort({ sortOrder: 1 });
  }
  const titles = [course.title, course.legacyTitle].filter(Boolean);
  return TrainingCourseModel.findOne({ title: { $in: titles } }).sort({ sortOrder: 1 });
};

for (const course of ACADEMY_COURSES) {
  const coursePayload = {
    title: course.title,
    tagline: course.tagline,
    description: course.description,
    milestone: course.milestone,
    coverUrl: `https://i.ytimg.com/vi/${course.lessons[0].video.id}/hqdefault.jpg`,
    status: 'published',
    sortOrder: course.sortOrder,
    archivedAt: null,
    updatedBy: admin._id,
  };

  let courseDoc = await findCourse(course);
  const courseCreated = !courseDoc;
  if (!courseDoc) {
    courseDoc = await TrainingCourseModel.create({
      ...coursePayload,
      publishedAt: now,
      createdBy: admin._id,
    });
  } else {
    courseDoc = await TrainingCourseModel.findByIdAndUpdate(
      courseDoc._id,
      {
        $set: {
          ...coursePayload,
          publishedAt: courseDoc.publishedAt ?? now,
          createdBy: courseDoc.createdBy ?? admin._id,
        },
      },
      { new: true },
    );
  }

  const existingLessons = await TrainingLessonModel.find({ courseId: courseDoc._id })
    .sort({ sortOrder: 1, createdAt: 1 });

  let lessonsCreated = 0;
  let lessonsUpdated = 0;
  let lessonsArchived = 0;

  for (const [index, lesson] of course.lessons.entries()) {
    const media = youtube(lesson);
    const lessonPayload = {
      courseId: courseDoc._id,
      title: lesson.title,
      summary: lesson.summary,
      body: lesson.body,
      takeaways: lesson.takeaways,
      transcript: lesson.transcript,
      youtubeId: media.youtubeId,
      youtubeUrl: media.youtubeUrl,
      thumbnailUrl: media.thumbnailUrl,
      durationSec: lesson.video.durationSec,
      quiz: lesson.quiz,
      status: 'published',
      sortOrder: index,
      updatedBy: admin._id,
    };

    const existing = existingLessons[index] ?? null;
    if (existing) {
      await TrainingLessonModel.findByIdAndUpdate(
        existing._id,
        { $set: { ...lessonPayload, createdBy: existing.createdBy ?? admin._id } },
        { new: true },
      );
      lessonsUpdated += 1;
    } else {
      await TrainingLessonModel.create({ ...lessonPayload, createdBy: admin._id });
      lessonsCreated += 1;
    }
  }

  for (const surplus of existingLessons.slice(course.lessons.length)) {
    if (surplus.status !== 'archived') {
      await TrainingLessonModel.findByIdAndUpdate(
        surplus._id,
        { $set: { status: 'archived', archivedAt: now, updatedBy: admin._id } },
        { new: true },
      );
      lessonsArchived += 1;
    }
  }

  await audit.record({
    actorId: String(admin._id),
    action: courseCreated ? 'training.course.create' : 'training.course.update',
    targetType: 'course',
    targetId: String(courseDoc._id),
    detail: {
      title: course.title,
      milestone: course.milestone,
      status: 'published',
      lessons: course.lessons.length,
      source: 'seed:academy-hybrid',
    },
  });

  summary.push({
    key: course.key,
    id: String(courseDoc._id),
    title: course.title,
    milestone: course.milestone,
    created: courseCreated,
    lessons: course.lessons.length,
    lessonsCreated,
    lessonsUpdated,
    lessonsArchived,
  });
}

// Keep the two mindset electives after the sales curriculum, and leave the
// archived Recruiting Machine at the end. Their lesson content is unchanged.
const sortOnly = [
  { title: 'Confidence Without Chasing', sortOrder: 8 },
  { title: 'The Long Game', sortOrder: 9 },
  { title: 'Recruiting Machine', sortOrder: 10 },
];
for (const item of sortOnly) {
  await TrainingCourseModel.updateOne(
    { title: item.title },
    { $set: { sortOrder: item.sortOrder, updatedBy: admin._id } },
  );
}

const counts = {
  publishedCourses: await TrainingCourseModel.countDocuments({ status: 'published' }),
  archivedCourses: await TrainingCourseModel.countDocuments({ status: 'archived' }),
  publishedLessons: await TrainingLessonModel.countDocuments({ status: 'published' }),
  archivedLessons: await TrainingLessonModel.countDocuments({ status: 'archived' }),
};

console.log(JSON.stringify({ database, admin: { id: String(admin._id), username: admin.username }, summary, counts }, null, 2));
await mongoose.connection.close(false);
