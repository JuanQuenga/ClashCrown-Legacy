/**
 * Helper module for autocomplete suggestions for player/clansearch
 */
export module AutocompleteHelper {
  /**
   * Convert player or clanprofiles to a valid json response for the search autocomplete plugin.
   * @param profiles The profiles which shall be converted to a valid autocomplete response
   */
  export function convertProfilesToAutocompleteResponse(profiles: { name: string; }[]): IAutocompleteResponse {
    const response: IAutocompleteResponse = {
      suggestions: []
    };

    for (const profile of profiles) {
      const obj: IAutocompleteSuggestion = {
        value: profile.name,
        data: profile
      };

      response.suggestions.push(obj);
    }

    return response;
  }

  /**
   * Escapes special chars which would influence the regex
   * @param input String to regex escape
   */
  export function escapeRegExp(input: string): string {
    return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // $& means the whole matched string
  }
}

export interface IAutocompleteSuggestion {
  value: String;
  data: {};
}

export interface IAutocompleteResponse {
  query?: String;
  suggestions: IAutocompleteSuggestion[];
}
