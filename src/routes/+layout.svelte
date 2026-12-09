<script>
  // Styles stay global during the framework migration so the original
  // workspaces, modals, sticky subtabs and mobile layouts remain unchanged.
  import '../style.css';
  import '../design.css';
  import '../workspace.css';
  import '../live-ops-update.css';
  import '../finance-analytics.css';
  import '../cash-feedback.css';
  import '../economy.css';
  import '../social-theme.css';
  import '../studio-management.css';
  import '../motion.css';
  import '../advisor-chat.css';

  let { children } = $props();
</script>

{@render children()}
