import { Component } from 'react';
import { Link } from 'react-router-dom';

export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-5 py-12 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Something went wrong</h1>
        <p className="mt-3 text-base leading-6 text-slate-600">This page could not be displayed. Please try again.</p>
        <button type="button" onClick={this.retry} className="mt-6 min-h-11 rounded-xl bg-blue-700 px-5 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200">Try again</button>
      </main>
    );
  }
}

export function AccessDeniedPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-5 py-12 text-center">
      <h1 className="text-2xl font-bold text-slate-900">You don’t have access</h1>
      <p className="mt-3 text-base leading-6 text-slate-600">This account cannot open this page. Sign in with the correct account or return to the home page.</p>
      <Link to="/login" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-blue-700 px-5 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200">Go to sign in</Link>
    </main>
  );
}

export function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-5 py-12 text-center">
      <p className="text-sm font-bold tracking-wide text-blue-700">404</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-3 text-base leading-6 text-slate-600">The page may have moved, or the address may be incorrect.</p>
      <Link to="/" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-blue-700 px-5 font-semibold text-white focus:outline-none focus:ring-4 focus:ring-blue-200">Go to home</Link>
    </main>
  );
}
