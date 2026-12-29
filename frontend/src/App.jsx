import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { BriefProvider } from './context/BriefContext';
import { Navbar } from './components/Navbar';
import { ScrollProgress } from './components/ScrollProgress';
import { Landing } from './pages/Landing';
import { Workspace } from './pages/Workspace';
import { Analysis } from './pages/Analysis';
import { ProjectBrief } from './pages/ProjectBrief';
import { ReplyResolve } from './pages/ReplyResolve';
import { Export } from './pages/Export';

function AnimatedRoutes() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <motion.main
        key={location.pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <Routes location={location}>
          <Route path="/" element={<Landing />} />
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
          <ScrollProgress />
          <Navbar />
          <AnimatedRoutes />
        </BrowserRouter>
      </BriefProvider>
    </MotionConfig>
  );
}
