import { Routes } from '@angular/router';

// Import Pages
import { LoginPage } from './features/auth/pages/login-page/login-page';
import { PricingPage } from './features/auth/pages/pricing-page/pricing-page';
import { SignupPage } from './features/auth/pages/signup-page/signup-page';
import { SignupSuccess } from './features/auth/pages/signup-success/signup-success';
import { SignupCancel } from './features/auth/pages/signup-cancel/signup-cancel';
import { InventoryDashboard } from './features/inventory/pages/inventory-dashboard/inventory-dashboard';
import { ClientDetail } from './features/crm/pages/client-detail/client-detail';
import { ClientList } from './features/crm/pages/client-list/client-list';
import { EmployeeList } from './features/employees/pages/employee-list/employee-list';
// import { NotFoundPage } from './shared/pages/not-found/not-found';

// Import Guards
import { authGuard } from './core/guards/auth-guard';
import { loginGuard } from './core/guards/login-guard';
import { adminGuard } from './core/guards/admin-guard';
import { featureGuard } from './core/guards/feature-guard';

// Import Layouts
import { MainLayout } from './core/layouts/main-layout/main-layout';
import { AuthLayout } from './features/auth/layout/auth-layout/auth-layout';

export const routes: Routes = [
    // =====================
    // Print pages (no app layout: just the slip, sized for the receipt printer)
    // ====================
    {
        path: 'print/repairs/:id',
        loadComponent: () => import('./features/repairs/pages/repair-print/repair-print').then((m) => m.RepairPrint),
        canActivate: [authGuard],
    },

    // =====================
    // Authentication routes (public)
    // ====================
    {
        path: '',
        component: AuthLayout,
        canActivate: [loginGuard],
        children: [
            { path: 'login', component: LoginPage },
            { path: 'pricing', component: PricingPage },
            { path: 'signup', component: SignupPage },
            { path: 'signup/success', component: SignupSuccess },
            { path: 'signup/cancel', component: SignupCancel },
            { path: '', redirectTo: 'login', pathMatch: 'full' }
        ]
    },

    // Protected routes (require authentication)
    {
        path: '', 
        component: MainLayout,
        canActivate: [authGuard],
        children: [
            // =====================
            // Inventory routes
            // ====================
            { path: 'inventory', component: InventoryDashboard },
        
            // =====================
            // CRM routes
            // ====================
            { path: 'clients', component: ClientList },
            { path: 'clients/:id', component: ClientDetail },

            // =====================
            // Admin routes (only visible to admins in the UI, but also protected by adminGuard)
            // ====================
            { path: 'employees', component: EmployeeList, canActivate: [adminGuard] },
        
            // =====================
            // Repairs routes (Pro+ feature)
            // ====================
            // Loaded only when opened, to keep the app's first download small
            {
                path: 'repairs',
                loadComponent: () => import('./features/repairs/pages/repairs/repairs').then((m) => m.Repairs),
                canActivate: [featureGuard('repairs')],
            },
            {
                path: 'repairs/:id',
                loadComponent: () => import('./features/repairs/pages/repair-detail/repair-detail').then((m) => m.RepairDetail),
                canActivate: [featureGuard('repairs')],
            },

            // =====================
            // Default route
            // ====================
            { path: '', redirectTo: '/inventory', pathMatch: 'full' },
        ]
    },

    // {
    //     path: '**',
    //     component: NotFoundPage
    // },

     
];