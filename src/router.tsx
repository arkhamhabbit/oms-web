import { createBrowserRouter } from 'react-router-dom'

import AppShell from '@/layouts/AppShell'
import AuthLayout from '@/layouts/AuthLayout'
import LoginPage from '@/pages/auth/LoginPage'
import AcceptInvitePage from '@/pages/auth/AcceptInvitePage'
import ResetPasswordPage from '@/pages/auth/ResetPasswordPage'
import ForcePasswordChangePage from '@/pages/auth/ForcePasswordChangePage'
import DashboardPage from '@/pages/DashboardPage'
import BrandsPage from '@/pages/BrandsPage'
import CategoriesPage from '@/pages/CategoriesPage'
import AttributesPage from '@/pages/AttributesPage'
import MediaLibraryPage from '@/pages/MediaLibraryPage'
import TagsPage from '@/pages/TagsPage'
import ProductsPage from '@/pages/ProductsPage'
import ProductDetailPage from '@/pages/ProductDetailPage'
import TeamPage from '@/pages/TeamPage'
import RolesPage from '@/pages/RolesPage'
import TeamMemberPage from '@/pages/TeamMemberPage'
import AuditPage from '@/pages/AuditPage'
import UsersPage from '@/pages/UsersPage'
import UserDetailPage from '@/pages/UserDetailPage'
import ProfilePage from '@/pages/ProfilePage'
import PricingPage from '@/pages/PricingPage'
import PricingVersionPage from '@/pages/PricingVersionPage'
import MembershipPage from '@/pages/MembershipPage'
import MembershipVersionPage from '@/pages/MembershipVersionPage'
import EarnPage from '@/pages/EarnPage'
import EarnVersionPage from '@/pages/EarnVersionPage'
import RewardsPage from '@/pages/RewardsPage'
import StepsPage from '@/pages/StepsPage'
import NotificationsPage from '@/pages/NotificationsPage'
import MessagesPage from '@/pages/MessagesPage'
import MessageEditPage from '@/pages/MessageEditPage'
import MessageLayoutPage from '@/pages/MessageLayoutPage'
import RewardFormPage from '@/pages/RewardFormPage'
import RewardDetailPage from '@/pages/RewardDetailPage'
import InvitesPage from '@/pages/InvitesPage'
import OrdersPage from '@/pages/OrdersPage'
import OrderDetailPage from '@/pages/OrderDetailPage'
import OrderNewPage from '@/pages/OrderNewPage'
import OrderSettingsPage from '@/pages/OrderSettingsPage'
import AppSettingsPage from '@/pages/AppSettingsPage'
import ShippingSettingsPage from '@/pages/ShippingSettingsPage'
import ShippingLogPage from '@/pages/ShippingLogPage'
import WarehousesPage from '@/pages/WarehousesPage'
import WarehouseDetailPage from '@/pages/WarehouseDetailPage'
import StockPage from '@/pages/StockPage'
import BatchesPage from '@/pages/BatchesPage'
import BatchDetailPage from '@/pages/BatchDetailPage'
import SuppliersPage from '@/pages/SuppliersPage'
import SupplierDetailPage from '@/pages/SupplierDetailPage'
import PurchaseOrdersPage from '@/pages/PurchaseOrdersPage'
import PurchaseOrderDetailPage from '@/pages/PurchaseOrderDetailPage'
import GoodsReceiptsPage from '@/pages/GoodsReceiptsPage'
import GoodsReceiptNewPage from '@/pages/GoodsReceiptNewPage'
import GoodsReceiptDetailPage from '@/pages/GoodsReceiptDetailPage'
import RequireAuth from '@/auth/RequireAuth'
import RequirePermission from '@/auth/RequirePermission'
import NotFoundPage from '@/pages/NotFoundPage'
import { onUnauthorized } from '@/api/client'
import { markSessionEnded } from '@/auth/session-hint'

export const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/accept-invite', element: <AcceptInvitePage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      // Authenticated (the member just logged in with a temporary password), but not yet
      // allowed into the shell — deliberately outside RequireAuth's element below, which
      // would otherwise redirect a mustChangePassword session straight back here forever.
      { path: '/force-password-change', element: <ForcePasswordChangePage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <DashboardPage /> },
          {
            path: '/brands',
            element: (
              <RequirePermission permission="catalog.brand.read">
                <BrandsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/categories',
            element: (
              <RequirePermission permission="catalog.category.read">
                <CategoriesPage />
              </RequirePermission>
            ),
          },
          {
            path: '/attributes',
            element: (
              <RequirePermission permission="catalog.attribute.read">
                <AttributesPage />
              </RequirePermission>
            ),
          },
          {
            path: '/media',
            element: (
              <RequirePermission permission="catalog.media.read">
                <MediaLibraryPage />
              </RequirePermission>
            ),
          },
          {
            path: '/tags',
            element: (
              <RequirePermission permission="catalog.attribute.read">
                <TagsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/products',
            element: (
              <RequirePermission permission="catalog.product.read">
                <ProductsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/products/:id',
            element: (
              <RequirePermission permission="catalog.product.read">
                <ProductDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/pricing',
            element: (
              <RequirePermission permission="pricing.read">
                <PricingPage />
              </RequirePermission>
            ),
          },
          {
            path: '/pricing/:id',
            element: (
              <RequirePermission permission="pricing.read">
                <PricingVersionPage />
              </RequirePermission>
            ),
          },
          {
            path: '/membership',
            element: (
              <RequirePermission permission="membership.read">
                <MembershipPage />
              </RequirePermission>
            ),
          },
          {
            path: '/membership/:id',
            element: (
              <RequirePermission permission="membership.read">
                <MembershipVersionPage />
              </RequirePermission>
            ),
          },
          {
            path: '/earn',
            element: (
              <RequirePermission permission="earn.read">
                <EarnPage />
              </RequirePermission>
            ),
          },
          {
            path: '/earn/:id',
            element: (
              <RequirePermission permission="earn.read">
                <EarnVersionPage />
              </RequirePermission>
            ),
          },
          {
            path: '/rewards',
            element: (
              <RequirePermission permission="rewards.read">
                <RewardsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/steps',
            element: (
              <RequirePermission permission="steps.read">
                <StepsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/notifications',
            element: (
              <RequirePermission permission="notifications.read">
                <NotificationsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/messages',
            element: (
              <RequirePermission permission="messages.read">
                <MessagesPage />
              </RequirePermission>
            ),
          },
          {
            path: '/messages/layout',
            element: (
              <RequirePermission permission="messages.read">
                <MessageLayoutPage />
              </RequirePermission>
            ),
          },
          {
            path: '/messages/:channel/:type',
            element: (
              <RequirePermission permission="messages.read">
                <MessageEditPage />
              </RequirePermission>
            ),
          },
          {
            path: '/rewards/new',
            element: (
              <RequirePermission permission="rewards.write">
                <RewardFormPage />
              </RequirePermission>
            ),
          },
          {
            path: '/rewards/:id',
            element: (
              <RequirePermission permission="rewards.read">
                <RewardDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/rewards/:id/edit',
            element: (
              <RequirePermission permission="rewards.write">
                <RewardFormPage />
              </RequirePermission>
            ),
          },
          {
            path: '/orders',
            element: (
              <RequirePermission permission="orders.read">
                <OrdersPage />
              </RequirePermission>
            ),
          },
          {
            path: '/orders/new',
            element: (
              <RequirePermission permission="orders.create">
                <OrderNewPage />
              </RequirePermission>
            ),
          },
          {
            path: '/orders/settings',
            element: (
              <RequirePermission permission="orders.read">
                <OrderSettingsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/settings/app',
            element: (
              <RequirePermission permission="app_settings.read">
                <AppSettingsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/shipping/settings',
            element: (
              <RequirePermission permission="shipping.settings">
                <ShippingSettingsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/shipping/log',
            element: (
              <RequirePermission permission="shipping.read">
                <ShippingLogPage />
              </RequirePermission>
            ),
          },
          {
            path: '/orders/:id',
            element: (
              <RequirePermission permission="orders.read">
                <OrderDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/inventory/warehouses',
            element: (
              <RequirePermission permission="warehouse.read">
                <WarehousesPage />
              </RequirePermission>
            ),
          },
          {
            path: '/inventory/warehouses/:id',
            element: (
              <RequirePermission permission="warehouse.read">
                <WarehouseDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/inventory/stock',
            element: (
              <RequirePermission permission="inventory.read">
                <StockPage />
              </RequirePermission>
            ),
          },
          {
            path: '/inventory/batches',
            element: (
              <RequirePermission permission="inventory.read">
                <BatchesPage />
              </RequirePermission>
            ),
          },
          {
            path: '/inventory/batches/:id',
            element: (
              <RequirePermission permission="inventory.read">
                <BatchDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/procurement/suppliers',
            element: (
              <RequirePermission permission="procurement.supplier.read">
                <SuppliersPage />
              </RequirePermission>
            ),
          },
          {
            path: '/procurement/suppliers/:id',
            element: (
              <RequirePermission permission="procurement.supplier.read">
                <SupplierDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/procurement/purchase-orders',
            element: (
              <RequirePermission permission="procurement.po.read">
                <PurchaseOrdersPage />
              </RequirePermission>
            ),
          },
          {
            path: '/procurement/purchase-orders/:id',
            element: (
              <RequirePermission permission="procurement.po.read">
                <PurchaseOrderDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/procurement/goods-receipts',
            element: (
              <RequirePermission permission="procurement.grn.read">
                <GoodsReceiptsPage />
              </RequirePermission>
            ),
          },
          {
            path: '/procurement/goods-receipts/new',
            element: (
              <RequirePermission permission="procurement.grn.create">
                <GoodsReceiptNewPage />
              </RequirePermission>
            ),
          },
          {
            path: '/procurement/goods-receipts/:id',
            element: (
              <RequirePermission permission="procurement.grn.read">
                <GoodsReceiptDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/users',
            element: (
              <RequirePermission permission="identity.user.read">
                <UsersPage />
              </RequirePermission>
            ),
          },
          {
            path: '/users/:id',
            element: (
              <RequirePermission permission="identity.user.read">
                <UserDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: '/invites',
            element: (
              <RequirePermission permission="invite.read">
                <InvitesPage />
              </RequirePermission>
            ),
          },
          {
            path: '/team',
            element: (
              <RequirePermission permission="team.read">
                <TeamPage />
              </RequirePermission>
            ),
          },
          {
            path: '/team/:id',
            element: (
              <RequirePermission permission="team.read">
                <TeamMemberPage />
              </RequirePermission>
            ),
          },
          {
            path: '/roles',
            element: (
              <RequirePermission permission="team.read">
                <RolesPage />
              </RequirePermission>
            ),
          },
          {
            path: '/audit',
            element: (
              <RequirePermission permission="audit.read">
                <AuditPage />
              </RequirePermission>
            ),
          },
          // No permission required beyond a live session — see ProfileResponse in the spec.
          { path: '/profile', element: <ProfilePage /> },
          // Anything else inside a live session: a real page in the shell, not the router's default.
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])

// A session that dies mid-app (revoked elsewhere, expired) surfaces as a 401 on whatever
// request happened to be in flight, not as a react-router navigation — this is what turns
// that into one. See the doc comment on `onUnauthorized` in api/client.ts for why the
// registration runs in this direction.
onUnauthorized(() => {
  // Remember that a session existed, so the login page can say why the admin is back there.
  markSessionEnded()
  if (router.state.location.pathname !== '/login') {
    router.navigate('/login')
  }
})
