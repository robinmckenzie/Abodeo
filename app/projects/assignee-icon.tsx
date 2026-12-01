// A thin circle, with a three-line arrow pointing right when selected. The
// radio button it stands for is hidden but still takes focus and keys.
export function AssigneeIcon({ isSelected }: { isSelected: boolean }) {
  return (
    <svg className="assignee-icon" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8.5" />
      {isSelected && (
        <path
          className="assignee-arrow"
          d="M5.5 10h9M11 6.5l3.5 3.5M11 13.5l3.5-3.5"
        />
      )}
    </svg>
  );
}
