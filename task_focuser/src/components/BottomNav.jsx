import { NavLink } from 'react-router-dom';

// Tasks stays highlighted on a task's details page (/tasks/:id).
export default function BottomNav() {
  const cls = ({ isActive }) => (isActive ? 'active' : undefined);
  return (
    <nav className="nav" aria-label="Main">
      <NavLink to="/" end className={cls}>✓ Today</NavLink>
      <NavLink to="/tasks" className={cls}>☰ Tasks</NavLink>
      <NavLink to="/account" className={cls}>◉ Account</NavLink>
    </nav>
  );
}
