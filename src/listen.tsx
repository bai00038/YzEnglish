import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useLocation } from 'react-router';
import { ListenPage } from './app/pages/ListenPage';
import './styles/index.css';

function BookListenApp() {
  const location = useLocation();
  const isListen = /^\/listen\/?$/.test(location.pathname);
  useEffect(() => {
    // Links in the shared unlock dialog must load the existing production app.
    // This independent build deliberately contains only the book listening page.
    if (!isListen) window.location.replace(location.pathname + location.search + location.hash);
  }, [isListen, location.pathname, location.search, location.hash]);
  return isListen ? <div className="min-h-screen bg-background text-foreground"><main><ListenPage /></main></div> : null;
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><BookListenApp /></BrowserRouter>);
