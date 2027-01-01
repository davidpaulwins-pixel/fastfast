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
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { RegisterVendor } from './pages/RegisterVendor';
import { RegisterRider } from './pages/RegisterRider';
import { RegisterCustomer } from './pages/RegisterCustomer';
import { RegisterProvider } from './pages/RegisterProvider';
import { RegisterAgent } from './pages/RegisterAgent';
import { RealEstate } from './pages/RealEstate';
import { PropertyDetail } from './pages/PropertyDetail';
import { AgentDashboard } from './pages/AgentDashboard';
import { AgentPropertyUpload } from './pages/AgentPropertyUpload';
import { VerifyIdentity } from './pages/VerifyIdentity';
import { YoungBrands } from './pages/YoungBrands';
import { RegisterBrand } from './pages/RegisterBrand';
import { BrandDashboard } from './pages/BrandDashboard';
import { PartyVenues } from './pages/PartyVenues';
import { VenueDetail } from './pages/VenueDetail';
import { RegisterVenue } from './pages/RegisterVenue';
import { VenueDashboard } from './pages/VenueDashboard';
import { Baby } from './pages/Baby';
import { Services } from './pages/Services';
import { RequestTracking } from './pages/RequestTracking';
import { ProviderDashboard } from './pages/ProviderDashboard';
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
        <Route path="/services" element={<Services />} />
        <Route path="/real-estate" element={<RealEstate />} />
        <Route path="/property/:propertyId" element={<PropertyDetail />} />
        <Route path="/request/:requestId" element={<RequestTracking />} />
        <Route path="/partner" element={<PartnerPay />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/register/vendor" element={<RegisterVendor />} />
        <Route path="/register/rider" element={<RegisterRider />} />
        <Route path="/register/customer" element={<RegisterCustomer />} />
        <Route path="/register/provider" element={<RegisterProvider />} />
        <Route path="/register/agent" element={<RegisterAgent />} />
        <Route path="/vendor" element={<VendorDashboard />} />
        <Route path="/rider" element={<RiderDashboard />} />
        <Route path="/provider" element={<ProviderDashboard />} />
        <Route path="/agent" element={<AgentDashboard />} />
        <Route path="/agent/property/:propertyId/upload" element={<AgentPropertyUpload />} />
        <Route path="/verify-identity" element={<VerifyIdentity />} />
        <Route path="/young-brands" element={<YoungBrands />} />
        <Route path="/register/brand" element={<RegisterBrand />} />
        <Route path="/brand" element={<BrandDashboard />} />
        <Route path="/party-venues" element={<PartyVenues />} />
        <Route path="/venue/:venueId" element={<VenueDetail />} />
        <Route path="/register/venue" element={<RegisterVenue />} />
        <Route path="/venue" element={<VenueDashboard />} />
        <Route path="/baby" element={<Baby />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
