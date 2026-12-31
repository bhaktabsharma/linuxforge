import { useState } from 'react';
import {
  MISSIONS,
  phaseMinutes,
  phases,
  TRACKS,
  type Level,
  type Phase,
  type Track,
} from '../course';
import { continueLesson, missingPrerequisites, stats, type Done } from '../progress';
import { Chip } from '../components/Chip';
import { LessonLink } from '../components/LessonLink';
import { ProgressBar } from '../components/ProgressBar';

const duration = (min: number) =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;

function PhaseCard({ phase, done, current }: { phase: Phase; done: Done; current: boolean }) {
  const { complete, total, percent } = stats(done, phase.lessons);
  const missing = missingPrerequisites(done, phase);
  const locked = missing.length > 0 && complete === 0;
  const required = phases.filter((p) => phase.requires.includes(p.key));
  const name = phase.group === MISSIONS ? phase.title : `Phase ${phase.key}: ${phase.title}`;

  return (
    <li className={`card phase-card ${locked ? 'locked' : ''}`}>
      <div className="phase-head">
        <h2>{name}</h2>
        <span className="muted">{percent}%</span>
      </div>
      <ProgressBar percent={percent} label={`${name} progress`} />
      <p className="phase-meta">
        <Chip tone={phase.level}>{phase.level}</Chip>
        <span>{duration(phaseMinutes(phase))}</span>
        <span>
          {complete}/{total} complete
        </span>
        {required.length > 0 && <span>Needs: {required.map((p) => p.key).join(', ')}</span>}
      </p>
      {locked && (
        <p className="lock-note">
          <span aria-hidden="true">🔒 </span>Locked: finish{' '}
          {missing.map((p) => `Phase ${p.key}`).join(' and ')} first.
        </p>
      )}
      <details open={current}>
        <summary>{locked ? 'Study anyway' : `${total} lessons`}</summary>
        <ul className="plain-list">
          {phase.lessons.map((l) => (
            <LessonLink key={l.id} lesson={l} done={done} />
          ))}
        </ul>
      </details>
    </li>
  );
}

export function Roadmap({ done, recent }: { done: Done; recent: string[] }) {
  const [level, setLevel] = useState<Level | ''>('');
  const [track, setTrack] = useState<Track | ''>('');
  const next = continueLesson(done, recent);
  const shown = phases.filter(
    (p) => (!level || p.level === level) && (!track || p.tracks.includes(track))
  );

  return (
    <div className="page">
      <h1>Roadmap</h1>
      <p className="muted">
        Follow the phases in order, or filter by level and career track. A locked phase is a
        recommendation: you can still open it. Times are rough estimates.
      </p>
      <div className="filters">
        <label>
          Level
          <select value={level} onChange={(e) => setLevel(e.target.value as Level | '')}>
            <option value="">All levels</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
          </select>
        </label>
        <label>
          Career track
          <select value={track} onChange={(e) => setTrack(e.target.value as Track | '')}>
            <option value="">All tracks</option>
            {Object.entries(TRACKS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <span className="muted" role="status">
          {shown.length} of {phases.length} shown
        </span>
      </div>
      <ol className="roadmap">
        {shown.map((p) => (
          <PhaseCard
            key={p.key}
            phase={p}
            done={done}
            current={Boolean(next && p.lessons.includes(next))}
          />
        ))}
      </ol>
      {!shown.length && <p>No phase matches both filters.</p>}
    </div>
  );
}
