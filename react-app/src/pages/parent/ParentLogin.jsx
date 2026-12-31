import { Navigate, useLocation } from 'react-router-dom';

export default function ParentLogin() {
  const location = useLocation();
  return <Navigate to="/login" replace state={{ ...(location.state || {}), accountType: 'parent' }} />;
}
