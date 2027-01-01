import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './pages/Layout';
import { Browse } from './pages/Browse';
import { Checkout } from './pages/Checkout';
import { Home } from './pages/Home';
import { OrderTracking } from './pages/OrderTracking';
import { Orders } from './pages/Orders';
import { PartnerPay } from './pages/PartnerPay';
import { SendPackage } from './pages/SendPackage';
import { Login } from './pages/Login';
import { RegisterVendor } from './pages/RegisterVendor';
import { RegisterRider } from './pages/RegisterRider';
import { RegisterCustomer } from './pages/RegisterCustomer';
import { VendorDashboard } from './pages/VendorDashboard';
import { RiderDashboard } from './pages/RiderDashboard';
import { AdminDashboard } from './pages/AdminDashboard';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/market" element={<Browse />} />
        <Route path="/send" element={<SendPackage />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/order/:orderId" element={<OrderTracking />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/partner" element={<PartnerPay />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register/vendor" element={<RegisterVendor />} />
        <Route path="/register/rider" element={<RegisterRider />} />
        <Route path="/register/customer" element={<RegisterCustomer />} />
        <Route path="/vendor" element={<VendorDashboard />} />
        <Route path="/rider" element={<RiderDashboard />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
