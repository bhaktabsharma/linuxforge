import { registry } from '../../engine';
import { allLessons } from '../../lessons';
import { MISSIONS, phases } from '../course';
import { href } from '../router';

export function Home({ started }: { started: boolean }) {
  const numbered = phases.filter((p) => p.group !== MISSIONS);
  const missions = allLessons.filter((l) => l.group === MISSIONS).length;
  const counts: [number, string][] = [
    [numbered.length, 'phases'],
    [allLessons.length - missions, 'lessons'],
    [missions, 'practice missions'],
    [registry.size, 'commands'],
  ];
  const features = [
    [
      'A terminal in the page',
      'Type real Linux commands against a simulated machine with files, users, permissions, processes, services and logs.',
    ],
    [
      'Checked by results',
      'A lab passes when the machine is in the right state, so any correct command works.',
    ],
    [
      'Security from the start',
      'Permissions, SSH, log analysis and investigation habits are part of the course, on a machine you cannot damage.',
    ],
    ['Private and free', 'No account and no server. Your progress stays in this browser.'],
  ];

  return (
    <div className="page home">
      <section className="hero">
        <p className="eyebrow">Open-source Linux security practice</p>
        <h1>Learn Linux by doing, then defend it.</h1>
        <p className="lead">
          LinuxForge teaches the command line, system administration and security basics through
          short lessons and hands-on labs that run entirely in your browser.
        </p>
        <div className="hero-actions">
          <a
            className="btn-primary"
            href={
              started ? href({ page: 'dashboard' }) : href({ page: 'lesson', id: allLessons[0].id })
            }
          >
            {started ? 'Continue learning' : 'Start the first lesson'}
          </a>
          <a className="btn-ghost" href={href({ page: 'roadmap' })}>
            See the roadmap
          </a>
          <a className="btn-ghost" href={href({ page: 'terminal' })}>
            Open the terminal
          </a>
        </div>
      </section>

      <dl className="counts">
        {counts.map(([n, label]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>

      <ul className="feature-grid">
        {features.map(([title, text]) => (
          <li key={title} className="card">
            <h2>{title}</h2>
            <p>{text}</p>
          </li>
        ))}
      </ul>

      <p className="small-print">
        The terminal is a simulation written for teaching. It is not a real Linux system and not
        every command or option exists. LinuxForge is an independent project and is not endorsed by
        Red Hat or any distribution.
      </p>
    </div>
  );
}
