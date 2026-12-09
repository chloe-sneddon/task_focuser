import { NavLink } from 'react-router-dom';

export default function BottomNav() {
  const cls = ({ isActive }) => (isActive ? 'active' : undefined);
  return (
    <nav className="nav" aria-label="Main">
      <NavLink to="/" end className={cls}>✓ Today</NavLink>
      <NavLink to="/tasks" end className={cls}>☰ Tasks</NavLink>
      <NavLink to="/account" className={cls}>◉ Account</NavLink>
    </nav>
  );
}
