import { useEffect } from 'react';
import { allLessons } from '../../lessons';
import { findLesson, minutes, MISSIONS, phaseOf, phases, TRACKS, type Track } from '../course';
import {
  badges,
  continueLesson,
  dailyChallenge,
  isComplete,
  pendingQuizzes,
  recommendations,
  stats,
} from '../progress';
import { href } from '../router';
import type { Lab } from '../useLab';
import { LessonLink } from '../components/LessonLink';
import { ProgressBar } from '../components/ProgressBar';

export function Dashboard({ lab }: { lab: Lab }) {
  const { done, data } = lab;
  const overall = stats(done);
  const next = continueLesson(done, data.recent);
  const phase = next && phaseOf(next);
  const daily = dailyChallenge(done, new Date(), data.daily);
  const challenge = findLesson(daily.id)!;
  const suggested = recommendations(done, next?.id);
  const quizzes = pendingQuizzes(done).slice(0, 3);
  const recent = data.recent.flatMap((id) => findLesson(id) ?? []);
  const missions = allLessons.filter((l) => l.group === MISSIONS);
  const earned = badges(done);

  const { saveDaily } = lab;
  useEffect(() => {
    saveDaily({ day: daily.day, id: daily.id });
  }, [saveDaily, daily.day, daily.id]);

  return (
    <div className="page">
      <h1>Dashboard</h1>
      <div className="card-grid">
        <section className="card wide">
          <h2>Continue learning</h2>
          {next && phase ? (
            <>
              <p className="card-title">{next.title}</p>
              <p className="muted">
                {next.group} · about {minutes(next)} min
              </p>
              <div className="hero-actions">
                <a className="btn-primary" href={href({ page: 'lesson', id: next.id })}>
                  {done.size ? 'Resume' : 'Start'}
                </a>
                <a className="btn-ghost" href={href({ page: 'terminal' })}>
                  Open terminal
                </a>
              </div>
            </>
          ) : (
            <p>Every lesson and mission is complete. Well done.</p>
          )}
        </section>

        <section className="card">
          <h2>Your progress</h2>
          <p className="big-number">{overall.percent}%</p>
          <ProgressBar percent={overall.percent} label="Overall progress" />
          <p className="muted">
            {overall.complete} of {overall.total} lessons and missions
          </p>
        </section>

        {phase && (
          <section className="card">
            <h2>Current phase</h2>
            <p className="card-title">{phase.title}</p>
            <ProgressBar percent={stats(done, phase.lessons).percent} label="Current phase" />
            <p className="muted">
              {stats(done, phase.lessons).complete} of {phase.lessons.length} complete
            </p>
            <a href={href({ page: 'roadmap' })}>View on the roadmap</a>
          </section>
        )}

        <section className="card">
          <h2>Daily challenge</h2>
          <p className="card-title">{challenge.title}</p>
          <p>{challenge.task}</p>
          {isComplete(done, challenge) ? (
            <p className="status-pill done">✓ Done today</p>
          ) : (
            <a href={href({ page: 'lesson', id: challenge.id })}>Take the challenge</a>
          )}
        </section>

        {quizzes.length > 0 && (
          <section className="card">
            <h2>Quizzes to finish</h2>
            <ul className="plain-list">
              {quizzes.map((l) => (
                <LessonLink key={l.id} lesson={l} done={done} />
              ))}
            </ul>
          </section>
        )}

        <section className="card">
          <h2>Recommended next</h2>
          {suggested.length ? (
            <ul className="plain-list">
              {suggested.map((l) => (
                <LessonLink key={l.id} lesson={l} done={done} />
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing new to suggest right now.</p>
          )}
        </section>

        <section className="card">
          <h2>Recent lessons</h2>
          {recent.length ? (
            <ul className="plain-list">
              {recent.map((l) => (
                <LessonLink key={l.id} lesson={l} done={done} />
              ))}
            </ul>
          ) : (
            <p className="muted">Lessons you open will appear here.</p>
          )}
        </section>

        <section className="card">
          <h2>Practice missions</h2>
          <ul className="plain-list">
            {missions.map((l) => (
              <LessonLink key={l.id} lesson={l} done={done} />
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Career tracks</h2>
          {(Object.keys(TRACKS) as Track[]).map((track) => {
            const lessons = phases
              .filter((p) => p.tracks.includes(track))
              .flatMap((p) => p.lessons);
            const { percent } = stats(done, lessons);
            return (
              <div key={track} className="meter">
                <span>{TRACKS[track]}</span>
                <span className="muted">{percent}%</span>
                <ProgressBar percent={percent} label={TRACKS[track]} />
              </div>
            );
          })}
        </section>

        <section className="card">
          <h2>Skills</h2>
          {phases
            .filter((p) => p.group !== MISSIONS)
            .map((p) => {
              const { percent } = stats(done, p.lessons);
              return (
                <div key={p.key} className="meter">
                  <span>{p.title}</span>
                  <span className="muted">{percent}%</span>
                  <ProgressBar percent={percent} label={p.title} />
                </div>
              );
            })}
        </section>

        <section className="card wide">
          <h2>
            Achievements ({earned.filter((b) => b.earned).length} of {earned.length})
          </h2>
          <ul className="badge-grid">
            {earned.map((b) => (
              <li key={b.name} className={b.earned ? 'badge earned' : 'badge'}>
                <strong>{b.name}</strong>
                <span>{b.earned ? 'Earned' : b.how}</span>
              </li>
            ))}
          </ul>
          <p className="small-print">
            Badges record practice in this browser. They are not accredited certificates.
          </p>
        </section>
      </div>
    </div>
  );
}
