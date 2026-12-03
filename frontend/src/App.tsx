import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { SharedLayout } from './components/SharedLayout';
import { HomePage } from './pages/HomePage';
import { DiscoverPage } from './pages/DiscoverPage';
import { FavoritePage } from './pages/FavoritePage';
import { MyQuizzesPage } from './pages/MyQuizzesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import AuthPage from './pages/AuthPage/AuthPage';
import PrivateRoute from './routes/PrivateRoute';
import { useAppDispatch, useAppSelector } from './redux/hooks';
import { refreshUser } from './redux/auth/operations';
import { QuizListPage } from './pages/QuizListPage'; 
import RestrictedRoute from './routes/RestrictedRoute';
import { selectIsRefreshing } from './redux/auth/selectors';
import SettingsPage from './pages/SettingsPage/SettingsPage';

function App() {
  const dispatch = useAppDispatch();
  const isRefreshing = useAppSelector(selectIsRefreshing);

  useEffect(() => {
    dispatch(refreshUser());
  }, [dispatch]);

  if (isRefreshing) {
    return <p>Loading...</p>;
  }

  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <Routes>
        <Route element={<SharedLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/adults" element={<QuizListPage ageGroup="adults" />} />
          <Route path="/children" element={<QuizListPage ageGroup="children" />} />

          <Route element={<RestrictedRoute />}>
            <Route path="/auth/:authType" element={<AuthPage />} />
          </Route>

          <Route element={<PrivateRoute />}>
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/favorites" element={<FavoritePage />} />
            <Route path="/my-quizzes" element={<MyQuizzesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      <Toaster />
    </BrowserRouter>
  );
}

export default App;