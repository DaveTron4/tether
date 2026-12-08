export interface User {
    id?: number;
    tenant_id?: string;
    tenant_name?: string;

    username: string;
    email?: string | null;
    full_name?: string | null;

    role: 'superadmin' | 'admin' | 'employee';

    created_at?: Date | string;
    /** Set when an admin turned this login off */
    disabled_at?: string | null;
}