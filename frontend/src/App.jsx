import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { BriefProvider } from './context/BriefContext';
import { AtmosphericBackground } from './components/AtmosphericBackground';
import { Navbar } from './components/Navbar';
import { ScrollProgress } from './components/ScrollProgress';
import { BackToTop } from './components/ScrollPrimitives';
import { Landing } from './pages/Landing';
import { About } from './pages/About';
import { Workspace } from './pages/Workspace';
import { Analysis } from './pages/Analysis';
import { ProjectBrief } from './pages/ProjectBrief';
import { ReplyResolve } from './pages/ReplyResolve';
import { Export } from './pages/Export';

function AnimatedRoutes() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.slice(1);
      const timer = setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 60);
      return () => clearTimeout(timer);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return undefined;
  }, [location.pathname, location.hash]);

  return (
    <AnimatePresence mode="wait">
      <motion.main
        key={location.pathname}
        initial={{ opacity: 0.92, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0.95, y: -3 }}
        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
        style={{ position: 'relative', zIndex: 1 }}
      >
        <Routes location={location}>
          <Route path="/" element={<Landing />} />
          <Route path="/about" element={<About />} />
          <Route path="/workspace" element={<Workspace />} />
          <Route path="/analysis" element={<Analysis />} />
          <Route path="/brief" element={<ProjectBrief />} />
          <Route path="/reply-resolve" element={<ReplyResolve />} />
          <Route path="/export" element={<Export />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.main>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BriefProvider>
        <BrowserRouter>
          <AtmosphericBackground />
          <ScrollProgress />
          <Navbar />
          <AnimatedRoutes />
          <BackToTop />
        </BrowserRouter>
      </BriefProvider>
    </MotionConfig>
  );
}
