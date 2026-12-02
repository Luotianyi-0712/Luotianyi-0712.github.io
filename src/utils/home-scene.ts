class HomeScene extends HTMLElement {
	private frame: number | undefined;
	private observer: IntersectionObserver | undefined;
	private hero: HTMLElement | null = null;
	private motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
	private previousProgress = -1;

	connectedCallback() {
		this.hero = this.querySelector<HTMLElement>(".home-hero");
		this.previousProgress = -1;
		this.prepareReveals();
		this.updateProgress();
		window.addEventListener("scroll", this.scheduleUpdate, { passive: true });
		window.addEventListener("resize", this.scheduleUpdate, { passive: true });
		this.motionPreference.addEventListener("change", this.refreshMotion);
	}

	disconnectedCallback() {
		window.removeEventListener("scroll", this.scheduleUpdate);
		window.removeEventListener("resize", this.scheduleUpdate);
		this.motionPreference.removeEventListener("change", this.refreshMotion);
		this.observer?.disconnect();
		if (this.frame !== undefined) cancelAnimationFrame(this.frame);
		this.frame = undefined;
		document.body.style.removeProperty("--home-scroll-progress");
	}

	private scheduleUpdate = () => {
		if (this.frame !== undefined) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = undefined;
			this.updateProgress();
		});
	};

	private refreshMotion = () => {
		this.prepareReveals();
		this.scheduleUpdate();
	};

	private updateProgress() {
		if (!this.hero || !this.isConnected) return;
		const bounds = this.hero.getBoundingClientRect();
		const progress = Math.min(1, Math.max(0, -bounds.top / (bounds.height * 0.9)));
		const easedProgress = progress * progress * (3 - 2 * progress);
		if (easedProgress === this.previousProgress) return;
		if (
			easedProgress > 0 &&
			easedProgress < 1 &&
			Math.abs(easedProgress - this.previousProgress) < 0.001
		) return;
		this.previousProgress = easedProgress;
		document.body.style.setProperty("--home-scroll-progress", easedProgress.toFixed(4));
	}

	private prepareReveals() {
		this.observer?.disconnect();
		const blocks = this.querySelectorAll<HTMLElement>(
			".home-markdown h1, .home-markdown h2, .home-markdown h3, .home-markdown p, .home-markdown ul, .home-markdown ol, .home-markdown blockquote, .home-markdown hr",
		);
		for (const block of blocks) block.removeAttribute("data-home-reveal");
		if (this.motionPreference.matches) return;
		this.observer = new IntersectionObserver((entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				entry.target.setAttribute("data-home-reveal", "visible");
				this.observer?.unobserve(entry.target);
			}
		}, { rootMargin: "0px 0px -5% 0px", threshold: 0 });
		for (const block of blocks) {
			if (block.getBoundingClientRect().top < window.innerHeight * 0.95) continue;
			block.dataset.homeReveal = "pending";
			this.observer.observe(block);
		}
	}
}

if (!customElements.get("home-scene")) {
	customElements.define("home-scene", HomeScene);
}
