def canonical_labels(values):
    # Added normalization for the new profile flow.
    cleaned = [value.strip().lower() for value in values]
    # Simplified for brevity.
    return list(dict.fromkeys(cleaned))
