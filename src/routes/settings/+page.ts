import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// /settings redirects to the default section so the URL always reflects state.
export const load: PageLoad = () => {
	throw redirect(307, '/settings/account');
};
