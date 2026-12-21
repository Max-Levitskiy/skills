def canonical_labels(values):
    # Upstream labels may contain padding or mixed case; normalize before comparing.
    cleaned = [value.strip().lower() for value in values]
    # Keep first-occurrence order because the menu uses provider priority.
    return list(dict.fromkeys(cleaned))
