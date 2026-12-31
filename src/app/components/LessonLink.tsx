import type { Lesson } from '../../lessons';
import { minutes, MISSIONS } from '../course';
import { isComplete, type Done } from '../progress';
import { href } from '../router';
import { Chip } from './Chip';

/** One lesson as a row in a list: title, markers, study time and completion. */
export function LessonLink({ lesson, done }: { lesson: Lesson; done: Done }) {
  const complete = isComplete(done, lesson);
  return (
    <li>
      <a className="lesson-row" href={href({ page: 'lesson', id: lesson.id })}>
        <span className={complete ? 'mark done' : 'mark'} aria-hidden="true">
          {complete ? '✓' : '○'}
        </span>
        <span className="lesson-row-title">
          {lesson.title}
          {complete && <span className="sr-only"> (completed)</span>}
        </span>
        {lesson.group === MISSIONS && <Chip tone="lab">Lab</Chip>}
        {lesson.quiz && <Chip>Quiz</Chip>}
        <span className="lesson-row-time">{minutes(lesson)} min</span>
      </a>
    </li>
  );
}
