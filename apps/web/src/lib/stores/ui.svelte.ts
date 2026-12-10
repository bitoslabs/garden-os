export interface Toast {
	id: string;
	title: string;
	description?: string;
	icon?: string;
	variant?: 'default' | 'success' | 'error' | 'warning' | 'info';
	timeout?: number;
}

class UIStore {
	toasts = $state<Toast[]>([]);
	cmdkOpen = $state(false);
	mobileNavOpen = $state(false);
	installPrompt = $state<any>(null);

	get canInstall(): boolean {
		return this.installPrompt !== null;
	}

	async triggerInstall(): Promise<boolean> {
		if (!this.installPrompt) return false;
		try {
			await this.installPrompt.prompt();
			const choice = await this.installPrompt.userChoice;
			this.installPrompt = null;
			return choice?.outcome === 'accepted';
		} catch {
			this.installPrompt = null;
			return false;
		}
	}

	toast(input: Omit<Toast, 'id'>) {
		const id = Math.random().toString(36).slice(2);
		const t: Toast = { id, timeout: 4000, variant: 'default', ...input };
		this.toasts.push(t);
		if (t.timeout && t.timeout > 0) {
			setTimeout(() => this.dismiss(id), t.timeout);
		}
		return id;
	}

	success(title: string, description?: string) {
		return this.toast({ title, description, variant: 'success' });
	}
	error(title: string, description?: string) {
		return this.toast({ title, description, variant: 'error' });
	}
	info(title: string, description?: string) {
		return this.toast({ title, description, variant: 'info' });
	}
	warn(title: string, description?: string) {
		return this.toast({ title, description, variant: 'warning' });
	}

	dismiss(id: string) {
		this.toasts = this.toasts.filter((t) => t.id !== id);
	}
}

export const ui = new UIStore();
