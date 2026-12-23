import { Link, NavLink, useNavigate } from "react-router-dom";
import { Activity, LogOut } from "lucide-react";

import useAuth from "../../hooks/useAuth.js";

const navLinkClass = ({ isActive }) =>
    `text-sm transition ${
        isActive
            ? "text-lime-300"
            : "text-zinc-400 hover:text-white"
    }`;

const Navbar = () => {
    const { user, isLoggedIn, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate("/");
    };

    return (
        <header className="sticky top-0 z-20 border-b border-white/10 bg-[#090c0a]/90 backdrop-blur">
            <nav
                className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6"
                aria-label="Main navigation"
            >
                <Link to="/" className="flex items-center gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime-300 text-black">
                        <Activity size={20} aria-hidden="true" />
                    </span>

                    <span>
                        <span className="block font-bold tracking-tight text-white">
                            Krikbuzz
                        </span>
                        <span className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                            Live cricket
                        </span>
                    </span>
                </Link>

                <div className="flex items-center gap-4 sm:gap-6">
                    <NavLink to="/" className={navLinkClass}>
                        Matches
                    </NavLink>

                    {isLoggedIn ? (
                        <div className="flex items-center gap-3">
                            <span className="hidden max-w-28 truncate text-sm text-zinc-300 sm:block">
                                {user?.name}
                            </span>

                            <button
                                type="button"
                                onClick={handleLogout}
                                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
                            >
                                <LogOut size={15} aria-hidden="true" />
                                <span className="hidden sm:inline">Log out</span>
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <Link
                                to="/login"
                                className="text-sm text-zinc-300 hover:text-white"
                            >
                                Log in
                            </Link>

                            <Link
                                to="/signup"
                                className="rounded-lg bg-lime-300 px-3 py-2 text-sm font-semibold text-black hover:bg-lime-200"
                            >
                                Sign up
                            </Link>
                        </div>
                    )}
                </div>
            </nav>
        </header>
    );
};

export default Navbar;