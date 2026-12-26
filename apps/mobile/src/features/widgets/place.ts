/** Only Android lets an app ask for a widget to be put on the home screen (place.android.ts). False: the person does it, and is shown how. */
export async function placeOnHomeScreen(_id: string): Promise<boolean> {
  return false;
}
