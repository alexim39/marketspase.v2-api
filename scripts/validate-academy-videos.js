import { ACADEMY_COURSES } from './data/academy-hybrid-courses.js';

/**
 * Verify every Academy video still exists, is embeddable and matches the
 * duration stored in the curriculum. Run before seeding.
 */

const lessons = ACADEMY_COURSES.flatMap((course) => course.lessons.map((lesson) => ({
  course: course.title,
  lesson: lesson.title,
  ...lesson.video,
})));

const unique = new Map();
for (const item of lessons) {
  if (!unique.has(item.id)) unique.set(item.id, item);
}

const results = [];
for (const item of unique.values()) {
  const result = { id: item.id, title: item.title, channel: item.channel, expected: item.durationSec };
  try {
    const oembed = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${item.id}&format=json`);
    result.oembed = oembed.status;
    if (oembed.ok) {
      const data = await oembed.json();
      result.oembedTitle = data.title;
      result.oembedAuthor = data.author_name;
    }
    const watch = await fetch(`https://www.youtube.com/watch?v=${item.id}`, {
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    const html = await watch.text();
    result.watch = watch.status;
    result.actual = Number(html.match(/"lengthSeconds":"(\d+)"/)?.[1] ?? 0);
    result.embed = html.match(/"playableInEmbed":(true|false)/)?.[1] ?? 'unknown';
    result.matchesDuration = result.actual === item.durationSec;
  } catch (error) {
    result.error = String(error);
  }
  results.push(result);
}

const problems = results.filter((item) => item.oembed !== 200 || item.embed === 'false' || (item.actual && !item.matchesDuration));
console.log(JSON.stringify({ checked: results.length, problems, results }, null, 2));
if (problems.length) process.exitCode = 1;
