import { allLessons, parseCommandEntry, type Lesson } from '../../lessons';
import { minutes, phaseOf } from '../course';
import { isComplete, isTaskDone, missingPrerequisites } from '../progress';
import { href } from '../router';
import type { Lab } from '../useLab';
import { PermCalc } from '../components/PermCalc';

function Quiz({ lesson, lab }: { lesson: Lesson; lab: Lab }) {
  const quiz = lesson.quiz!;
  const pick = lab.picks[lesson.id];
  return (
    <fieldset className="quiz-card">
      <legend className="card-label full-width">
        <span>Knowledge Check</span>
      </legend>
      <div className="quiz-question">{quiz.q}</div>
      <div className="quiz-options">
        {quiz.options.map((option, i) => {
          const result = pick !== i ? '' : i === quiz.answer ? 'correct' : 'wrong';
          return (
            <button
              key={option}
              type="button"
              className={`quiz-option ${result}`}
              aria-pressed={pick === i}
              onClick={() => lab.answerQuiz(lesson, i)}
            >
              <span className="quiz-option-key">{String.fromCharCode(65 + i)}</span>
              <span>{option}</span>
            </button>
          );
        })}
      </div>
      {pick !== undefined && (
        <p className={`quiz-feedback ${pick === quiz.answer ? 'correct' : 'wrong'}`} role="status">
          {pick === quiz.answer
            ? `Correct. ${quiz.why}`
            : 'Not quite. Reread the lesson and try again.'}
        </p>
      )}
    </fieldset>
  );
}

function PageLink({ lesson, label }: { lesson: Lesson | undefined; label: string }) {
  return lesson ? (
    <a className="nav-arrow-btn" href={href({ page: 'lesson', id: lesson.id })}>
      {label}
    </a>
  ) : (
    <span className="nav-arrow-btn disabled" aria-disabled="true">
      {label}
    </span>
  );
}

export function LessonPage({ lesson, lab }: { lesson: Lesson; lab: Lab }) {
  const at = allLessons.indexOf(lesson);
  const missing = missingPrerequisites(lab.done, phaseOf(lesson));
  const complete = isComplete(lab.done, lesson);

  return (
    <article className="lesson">
      <div className="lesson-topbar">
        <span className="phase-badge">{lesson.group}</span>
        <div className="lesson-nav-arrows">
          <PageLink lesson={allLessons[at - 1]} label="← Prev" />
          <PageLink lesson={allLessons[at + 1]} label="Next →" />
        </div>
      </div>

      <div className="lesson-header">
        <h1>{lesson.title}</h1>
        <span className={`status-pill ${complete ? 'done' : 'pending'}`}>
          {complete ? '✓ Completed' : `Lesson ${at + 1} of ${allLessons.length}`}
        </span>
      </div>
      <p className="muted">About {minutes(lesson)} minutes</p>

      {missing.length > 0 && !complete && (
        <p className="lock-note">
          This lesson builds on {missing.map((p) => `Phase ${p.key} (${p.title})`).join(' and ')}.
          You can continue, or <a href={href({ page: 'roadmap' })}>see the roadmap</a>.
        </p>
      )}

      <div className="lesson-body">
        {lesson.text.map((t) => (
          <p key={t}>{t}</p>
        ))}
      </div>

      {lesson.diagram && (
        <div className="diagram-card">
          <div className="card-label">
            <span>Architecture &amp; Flow</span>
          </div>
          <pre className="diagram-pre mono" tabIndex={0}>
            {lesson.diagram}
          </pre>
        </div>
      )}

      {lesson.calc && <PermCalc onInsert={lab.insert} />}

      {lesson.commands && lesson.commands.length > 0 && (
        <div className="commands-card">
          <div className="card-label">
            <span>Key Commands</span>
          </div>
          <ul className="commands-list">
            {lesson.commands.map((raw) => {
              const { cmd, desc } = parseCommandEntry(raw);
              return (
                <li key={raw} className="command-row">
                  <div className="command-info">
                    <code className="command-syntax">{cmd}</code>
                    {desc && <span className="command-desc">{desc}</span>}
                  </div>
                  <button
                    type="button"
                    className="insert-btn"
                    title="Insert into terminal"
                    onClick={() => lab.insert(`${cmd.split(' ')[0]} `)}
                  >
                    Insert
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="task-card">
        <div className="task-header">
          <span className="task-label">Lab Objective</span>
          {isTaskDone(lab.done, lesson) && (
            <span className="status-pill done" role="status">
              ✓ Task done
            </span>
          )}
        </div>
        <p className="task-text">{lesson.task}</p>
        <details key={lesson.id} className="hint-details">
          <summary className="hint-summary">Show hint</summary>
          <div className="hint-box">
            <code className="hint-code">{lesson.hint}</code>
            {/* A lesson with a solution has a hint in prose, which cannot be run. */}
            {!lesson.solution && (
              <button type="button" className="insert-btn" onClick={() => lab.insert(lesson.hint)}>
                Try
              </button>
            )}
          </div>
        </details>
      </div>

      {lesson.quiz && <Quiz lesson={lesson} lab={lab} />}
    </article>
  );
}
