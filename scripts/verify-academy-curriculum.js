import 'dotenv/config';
import mongoose from 'mongoose';
import { ACADEMY_COURSES } from './data/academy-hybrid-courses.js';

/** Verify the live Academy matches the hybrid curriculum and has usable lessons. */

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.ab5nviz.mongodb.net/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`;

await mongoose.connect(uri);
const db = mongoose.connection.db;
const courses = await db.collection('training_courses').find({ status: 'published' }).sort({ sortOrder: 1 }).toArray();
const lessons = await db.collection('training_lessons').find({ status: 'published' }).sort({ sortOrder: 1 }).toArray();
const issues = [];
const report = [];

for (const expected of ACADEMY_COURSES) {
  const course = courses.find((row) => expected.milestone
    ? row.milestone === expected.milestone
    : row.title === expected.title);
  if (!course) {
    issues.push(`Missing course: ${expected.title}`);
    continue;
  }
  if (course.title !== expected.title) issues.push(`Title mismatch: ${expected.title} -> ${course.title}`);
  const courseLessons = lessons.filter((lesson) => String(lesson.courseId) === String(course._id));
  if (courseLessons.length !== expected.lessons.length) {
    issues.push(`${expected.title}: expected ${expected.lessons.length} lessons, found ${courseLessons.length}`);
  }
  for (const [index, expectedLesson] of expected.lessons.entries()) {
    const lesson = courseLessons[index];
    if (!lesson) {
      issues.push(`${expected.title}: missing lesson ${index + 1} (${expectedLesson.title})`);
      continue;
    }
    if (lesson.title !== expectedLesson.title) issues.push(`${expected.title}: lesson ${index + 1} title mismatch`);
    if (lesson.youtubeId !== expectedLesson.video.id) issues.push(`${expected.title}: ${lesson.title} video mismatch`);
    if (!lesson.body || lesson.body.length < 400) issues.push(`${expected.title}: ${lesson.title} body too short`);
    if (!Array.isArray(lesson.quiz) || lesson.quiz.length < 3) issues.push(`${expected.title}: ${lesson.title} quiz too short`);
    if (!Array.isArray(lesson.takeaways) || lesson.takeaways.length < 3) issues.push(`${expected.title}: ${lesson.title} takeaways too short`);
    for (const [questionIndex, question] of (lesson.quiz ?? []).entries()) {
      if (!Array.isArray(question.options) || question.options.length < 2) {
        issues.push(`${expected.title}: ${lesson.title} quiz ${questionIndex + 1} has too few options`);
      } else if (!Number.isInteger(question.answer) || question.answer < 0 || question.answer >= question.options.length) {
        issues.push(`${expected.title}: ${lesson.title} quiz ${questionIndex + 1} has an invalid answer index`);
      }
    }
  }
  report.push({
    title: course.title,
    milestone: course.milestone,
    sortOrder: course.sortOrder,
    lessons: courseLessons.length,
    videos: courseLessons.map((lesson) => lesson.youtubeId),
  });
}

const oldPublished = await db.collection('training_lessons').countDocuments({
  status: 'published',
  title: { $in: [
    'Start here: the official IPO orientation',
    'The business model: how you earn',
    'How commissions flow',
    'Onboard and duplicate your first recruit',
    'The non-negotiable week',
    'Raising leaders, not followers',
    'Recruit 20 people in 10 days',
  ] },
});
if (oldPublished > 0) issues.push(`${oldPublished} old network-marketing lessons are still published`);

const archived = await db.collection('training_lessons').countDocuments({ status: 'archived' });
console.log(JSON.stringify({
  database: mongoose.connection.name,
  publishedCourses: courses.length,
  publishedLessons: lessons.length,
  archivedLessons: archived,
  issues,
  report,
}, null, 2));

await mongoose.connection.close(false);
if (issues.length) process.exitCode = 1;
