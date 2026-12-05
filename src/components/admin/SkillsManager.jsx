import { useEffect, useState } from "react";
import { FiCheck, FiEdit2, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import {
  createSkill,
  createSkillGroup,
  deleteSkill,
  deleteSkillGroup,
  listSkillGroups,
  updateSkill,
  updateSkillGroup,
} from "../../lib/skillRepository";
import { supabase } from "../../lib/supabaseClient";

const EMPTY_GROUP = {
  category: "",
  title: "",
  summary: "",
  sortOrder: "1",
};

const inputClassName =
  "min-h-[42px] w-full rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/65 bg-[var(--surface-input)] px-3.5 text-sm text-[color:var(--text-pure-white)] placeholder:text-[color:var(--text-muted-silver)] transition-colors focus:border-[color:var(--glow-soft-violet)] focus:bg-[var(--surface-input-focus)] focus:outline-none";

const buttonClassName =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[var(--radius-button)] border border-[color:var(--border-subtle-silver)]/60 bg-[var(--surface-control)] px-3.5 py-1.5 text-xs font-medium text-[color:var(--text-soft-silver)] transition-colors hover:border-[color:var(--glow-soft-violet)] hover:text-[color:var(--text-pure-white)] whitespace-nowrap shrink-0";

function errorMessage(error) {
  return error instanceof Error ? error.message : "The skills update failed.";
}

export default function SkillsManager() {
  const [groups, setGroups] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [groupForm, setGroupForm] = useState(EMPTY_GROUP);
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [technologyInputs, setTechnologyInputs] = useState({});
  const [editingTechnology, setEditingTechnology] = useState(null);
  const [confirmGroupId, setConfirmGroupId] = useState(null);
  const [confirmTechnologyId, setConfirmTechnologyId] = useState(null);

  async function refreshGroups() {
    const rows = await listSkillGroups();
    setGroups(rows);
  }

  useEffect(() => {
    let active = true;

    async function loadGroups() {
      try {
        const rows = await listSkillGroups();
        if (active) {
          setGroups(rows);
          setError("");
        }
      } catch (loadError) {
        if (active) {
          setError(errorMessage(loadError));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadGroups();
    const channel = supabase
      ? supabase
          .channel("admin-skills")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "skill_groups" },
            () => void loadGroups()
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "skills" },
            () => void loadGroups()
          )
          .subscribe((status) => {
            if (
              active &&
              (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
            ) {
              setError("Live skill updates are unavailable.");
            }
          })
      : null;

    return () => {
      active = false;
      if (channel && supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, []);

  async function runMutation(operation, successMessage) {
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      await operation();
      await refreshGroups();
      setNotice(successMessage);
      return true;
    } catch (mutationError) {
      setError(errorMessage(mutationError));
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  function resetGroupForm() {
    setGroupForm(EMPTY_GROUP);
    setEditingGroupId(null);
  }

  async function handleSaveGroup(event) {
    event.preventDefault();
    const group = {
      category: groupForm.category.trim(),
      title: groupForm.title.trim(),
      summary: groupForm.summary.trim(),
      sortOrder: Number(groupForm.sortOrder),
    };
    if (
      !group.category ||
      !group.title ||
      !Number.isInteger(group.sortOrder) ||
      group.sortOrder < 0 ||
      group.sortOrder > 1000
    ) {
      setError("Enter a category, group title, and order between 0 and 1000.");
      return;
    }

    const isEditing = Boolean(editingGroupId);
    const saved = await runMutation(
      () =>
        isEditing
          ? updateSkillGroup(editingGroupId, group)
          : createSkillGroup(group),
      isEditing ? "Skill group updated." : "Skill group created."
    );
    if (saved) {
      resetGroupForm();
    }
  }

  function startEditingGroup(group) {
    setEditingGroupId(group.id);
    setGroupForm({
      category: group.category,
      title: group.title,
      summary: group.summary,
      sortOrder: String(group.sortOrder),
    });
    setError("");
    setNotice("");
  }

  async function handleAddTechnology(event, group) {
    event.preventDefault();
    const name = (technologyInputs[group.id] || "").trim();
    if (!name) {
      setError("Enter a technology name before adding it.");
      return;
    }
    const sortOrder =
      Math.max(0, ...group.items.map((item) => item.sortOrder || 0)) + 1;
    if (sortOrder > 1000) {
      setError("This skill group has reached its technology limit.");
      return;
    }
    const saved = await runMutation(
      () => createSkill(group.id, name, sortOrder),
      `${name} added to ${group.title}.`
    );
    if (saved) {
      setTechnologyInputs((current) => ({ ...current, [group.id]: "" }));
    }
  }

  async function handleSaveTechnology(event) {
    event.preventDefault();
    const name = editingTechnology?.name.trim();
    if (!editingTechnology || !name) {
      setError("Enter a technology name before saving.");
      return;
    }
    const technology = editingTechnology;
    const saved = await runMutation(
      () => updateSkill(technology.id, name),
      "Technology updated."
    );
    if (saved) {
      setEditingTechnology(null);
    }
  }

  async function handleDeleteGroup(group) {
    const deleted = await runMutation(
      () => deleteSkillGroup(group.id),
      `${group.title} and its technologies were deleted.`
    );
    if (deleted) {
      setConfirmGroupId(null);
    }
  }

  async function handleDeleteTechnology(technology) {
    const deleted = await runMutation(
      () => deleteSkill(technology.id),
      `${technology.name} deleted.`
    );
    if (deleted) {
      setConfirmTechnologyId(null);
    }
  }

  return (
    <section aria-labelledby="skills-admin-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2
          id="skills-admin-heading"
          className="text-2xl font-semibold text-[color:var(--text-pure-white)]"
        >
          Manage Skills &amp; Technologies
        </h2>
        <p className="text-sm text-[color:var(--text-muted-silver)]">
          Add, edit, or remove portfolio skill groups and their technologies.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-button)] border border-rose-500/40 dark:border-rose-400/40 bg-rose-500/10 dark:bg-rose-950/35 px-4 py-3 text-sm text-rose-700 dark:text-rose-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-[var(--radius-button)] border border-emerald-500/40 dark:border-emerald-400/35 bg-emerald-500/10 dark:bg-emerald-950/25 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}

      <form
        onSubmit={handleSaveGroup}
        className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-5 sm:p-6 shadow-[var(--shadow-card)] backdrop-blur-md"
      >
        <h3 className="text-lg font-medium text-[color:var(--text-silver-white)]">
          {editingGroupId ? "Edit skill group" : "Create skill group"}
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs text-[color:var(--text-soft-silver)]">
            Category
            <input
              required
              maxLength={80}
              value={groupForm.category}
              onChange={(event) =>
                setGroupForm((current) => ({
                  ...current,
                  category: event.target.value,
                }))
              }
              placeholder="Frontend & Mobile"
              className={inputClassName}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-[color:var(--text-soft-silver)]">
            Group title
            <input
              required
              maxLength={120}
              value={groupForm.title}
              onChange={(event) =>
                setGroupForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              placeholder="Frontend Development"
              className={inputClassName}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-[color:var(--text-soft-silver)] md:col-span-2">
            Description
            <textarea
              rows={2}
              maxLength={1000}
              value={groupForm.summary}
              onChange={(event) =>
                setGroupForm((current) => ({
                  ...current,
                  summary: event.target.value,
                }))
              }
              placeholder="Short description shown on the portfolio."
              className={`${inputClassName} py-2.5`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-[color:var(--text-soft-silver)] md:max-w-48">
            Display order
            <input
              type="number"
              min={0}
              max={1000}
              value={groupForm.sortOrder}
              onChange={(event) =>
                setGroupForm((current) => ({
                  ...current,
                  sortOrder: event.target.value,
                }))
              }
              className={inputClassName}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={isSaving} className={buttonClassName}>
            {editingGroupId ? (
              <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <FiPlus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isSaving
              ? "Saving..."
              : editingGroupId
                ? "Save group"
                : "Add group"}
          </button>
          {editingGroupId && (
            <button
              type="button"
              onClick={resetGroupForm}
              className={buttonClassName}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      {isLoading ? (
        <div
          role="status"
          aria-label="Loading skills"
          className="flex flex-col gap-4"
        >
          <span className="sr-only">Loading skills...</span>
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              aria-hidden="true"
              className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/35 bg-[var(--surface-card)] p-5 animate-pulse"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-2 flex-1">
                  <div className="h-3 w-20 rounded-full bg-[var(--surface-skeleton-base)]" />
                  <div className="h-5 w-44 rounded-lg bg-[var(--surface-skeleton-accent)]" />
                  <div className="h-3.5 w-2/3 rounded-full bg-[var(--surface-skeleton-base)]" />
                </div>
                <div className="flex gap-2">
                  <div className="h-9 w-20 rounded-[var(--radius-button)] bg-[var(--surface-skeleton-accent)]" />
                  <div className="h-9 w-20 rounded-[var(--radius-button)] bg-[var(--surface-skeleton-base)]" />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="h-9 w-20 rounded-full bg-[var(--surface-skeleton-accent)]" />
                <div className="h-9 w-24 rounded-full bg-[var(--surface-skeleton-accent)]" />
                <div className="h-9 w-16 rounded-full bg-[var(--surface-skeleton-accent)]" />
                <div className="h-9 w-28 rounded-full bg-[var(--surface-skeleton-accent)]" />
              </div>
            </div>
          ))}
        </div>
      ) : groups.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-[color:var(--border-glass)]/50 bg-[var(--surface-card)] p-8 text-center text-sm text-[color:var(--text-muted-silver)]">
          No skill groups are stored yet. Add one above.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => (
            <article
              key={group.id}
              className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[color:var(--border-subtle-silver)]/45 bg-[var(--surface-card)] p-5 sm:p-6 shadow-[var(--shadow-card)] backdrop-blur-md transition-colors hover:border-[color:var(--border-glass)]/75"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-[color:var(--glow-pale-lavender)]">
                    {group.category}
                  </p>
                  <h3 className="mt-1 text-lg font-medium text-[color:var(--text-pure-white)]">
                    {group.title}
                  </h3>
                  {group.summary && (
                    <p className="mt-1 text-sm text-[color:var(--text-muted-silver)]">
                      {group.summary}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => startEditingGroup(group)}
                    className={buttonClassName}
                  >
                    <FiEdit2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </button>
                  {confirmGroupId === group.id ? (
                    <>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleDeleteGroup(group)}
                        className={`${buttonClassName} border-rose-500/50 dark:border-rose-400/50 text-rose-700 dark:text-rose-200`}
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmGroupId(null)}
                        aria-label="Cancel group deletion"
                        className={buttonClassName}
                      >
                        <FiX className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmGroupId(group.id)}
                      className={`${buttonClassName} text-rose-600 dark:text-rose-300`}
                    >
                      <FiTrash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
              </div>

              <ul className="flex flex-wrap gap-2">
                {group.items.map((technology) => (
                  <li
                    key={technology.id}
                    className="flex min-h-[38px] items-center gap-2 rounded-full border border-[color:var(--border-glass)]/45 bg-[var(--surface-pill)] px-3 py-1.5 text-sm text-[color:var(--text-silver-white)]"
                  >
                    {editingTechnology?.id === technology.id ? (
                      <form
                        onSubmit={handleSaveTechnology}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          autoFocus
                          required
                          maxLength={80}
                          aria-label="Technology name"
                          value={editingTechnology.name}
                          onChange={(event) =>
                            setEditingTechnology((current) => ({
                              ...current,
                              name: event.target.value,
                            }))
                          }
                          className="w-36 bg-transparent text-xs outline-none"
                        />
                          <button
                            type="submit"
                            disabled={isSaving}
                            aria-label="Save technology"
                            className="text-emerald-600 dark:text-emerald-300"
                          >
                            <FiCheck aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTechnology(null)}
                            aria-label="Cancel technology edit"
                            className="text-[color:var(--text-muted-silver)]"
                          >
                            <FiX aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <span>{technology.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingTechnology({
                                id: technology.id,
                                name: technology.name,
                              })
                            }
                            aria-label={`Edit ${technology.name}`}
                            className="text-[color:var(--text-muted-silver)] hover:text-[color:var(--text-pure-white)]"
                          >
                            <FiEdit2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                          {confirmTechnologyId === technology.id ? (
                            <>
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() =>
                                  void handleDeleteTechnology(technology)
                                }
                                aria-label={`Confirm deleting ${technology.name}`}
                                className="text-rose-600 dark:text-rose-300"
                              >
                                <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmTechnologyId(null)}
                                aria-label="Cancel technology deletion"
                                className="text-[color:var(--text-muted-silver)]"
                              >
                                <FiX className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTechnologyId(technology.id)
                              }
                              aria-label={`Delete ${technology.name}`}
                              className="text-rose-600 dark:text-rose-300/80 hover:text-rose-700 dark:hover:text-rose-200"
                            >
                              <FiTrash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </>
                      )}
                  </li>
                ))}
              </ul>

              <form
                onSubmit={(event) => void handleAddTechnology(event, group)}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  required
                  maxLength={80}
                  value={technologyInputs[group.id] || ""}
                  onChange={(event) =>
                    setTechnologyInputs((current) => ({
                      ...current,
                      [group.id]: event.target.value,
                    }))
                  }
                  placeholder="Add a technology to this group"
                  aria-label={`Add technology to ${group.title}`}
                  className={`${inputClassName} sm:max-w-sm`}
                />
                <button
                  type="submit"
                  disabled={isSaving}
                  className={buttonClassName}
                >
                  <FiPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add technology
                </button>
              </form>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
