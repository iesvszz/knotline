> [!IMPORTANT]
> Preserve published Git history. Do not force-push, rebase, amend, or squash
> commits that have already been pushed. Keep the branch in a working state.

- The whole visitor journey (hero → shelf → focus → 3D reader) lives in one `Experience` component with a phase state; route files only pick the starting phase — keeps cinematic transitions continuous without page navigations.
- The 3D reader (React Three Fiber) is lazy-loaded and only rendered client-side — WebGL and canvas page textures can't run during SSR.
