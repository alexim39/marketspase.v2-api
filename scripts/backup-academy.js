import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';

/** Snapshot the Academy collections before a curriculum migration. */

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.ab5nviz.mongodb.net/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`;

await mongoose.connect(uri);
const db = mongoose.connection.db;
const collections = ['training_courses', 'training_lessons', 'training_progress'];
const snapshot = { exportedAt: new Date().toISOString(), database: mongoose.connection.name, collections: {} };
for (const name of collections) {
  snapshot.collections[name] = await db.collection(name).find({}).toArray();
}
const dir = path.join(process.cwd(), 'scripts', 'backups');
await fs.mkdir(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const file = path.join(dir, `academy-${stamp}.json`);
await fs.writeFile(file, JSON.stringify(snapshot, null, 2), 'utf8');
console.log(JSON.stringify({
  file,
  courses: snapshot.collections.training_courses.length,
  lessons: snapshot.collections.training_lessons.length,
  progressRows: snapshot.collections.training_progress.length,
}, null, 2));
await mongoose.connection.close(false);
