import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { ToastViewport } from './components/ui/Toast';

const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })));
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const Calendars = lazy(() => import('./pages/Calendars').then((m) => ({ default: m.Calendars })));
const Classes = lazy(() => import('./pages/Classes').then((m) => ({ default: m.Classes })));
const CurricularUnits = lazy(() =>
  import('./pages/CurricularUnits').then((m) => ({ default: m.CurricularUnits }))
);
const Schedules = lazy(() => import('./pages/Schedules').then((m) => ({ default: m.Schedules })));
const ClassEditor = lazy(() =>
  import('./pages/ClassEditor').then((m) => ({ default: m.ClassEditor }))
);
const TeachingPlanEditor = lazy(() =>
  import('./pages/TeachingPlanEditor').then((m) => ({ default: m.TeachingPlanEditor }))
);
const TeachingPlans = lazy(() =>
  import('./pages/TeachingPlans').then((m) => ({ default: m.TeachingPlans }))
);
const EvaluationPanel = lazy(() =>
  import('./pages/EvaluationPanel').then((m) => ({ default: m.EvaluationPanel }))
);
const AdminRoute = lazy(() => import('./components/AdminRoute'));

function RouteLoader() {
  return (
    <div className="min-h-[60vh] bg-surface flex flex-col items-center justify-center gap-3 text-on-surface">
      <div className="w-9 h-9 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
      <span className="font-label-sm text-secondary uppercase tracking-wider">
        Carregando módulo...
      </span>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ToastViewport />
      <Suspense fallback={<RouteLoader />}>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<AppLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/calendars" element={<Calendars />} />
            <Route path="/classes" element={<Classes />} />
            <Route path="/classes/edit/:id" element={<ClassEditor />} />
            <Route
              path="/classes/:classId/modules/:moduleIndex/teaching-plan"
              element={<TeachingPlanEditor />}
            />
            <Route path="/units" element={<CurricularUnits />} />
            <Route path="/schedules" element={<Schedules />} />
            <Route path="/teaching-plans" element={<TeachingPlans />} />
            <Route path="/evaluation" element={<EvaluationPanel />} />
            <Route path="/admin" element={<AdminRoute />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
