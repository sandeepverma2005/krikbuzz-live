import { Link } from "react-router-dom";

const NotFound = () => {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-73px)] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-lime-300">
        404
      </p>
      <h1 className="mt-2 text-3xl font-bold text-white">Page not found</h1>
      <p className="mt-3 text-sm text-zinc-400">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-xl bg-lime-300 px-5 py-2.5 text-sm font-semibold text-black hover:bg-lime-200"
      >
        Back to matches
      </Link>
    </main>
  );
};

export default NotFound;