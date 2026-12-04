import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { getAddress } from '../../services/apiGeocoding';

function getPosition() {
  return new Promise(function (resolve, reject) {
    navigator.geolocation.getCurrentPosition(resolve, reject);
  });
}

export const fetchAddress = createAsyncThunk(
  'user/fetchAddress',
  async function () {
    // 1) We get the user's geolocation position
    const positionObj = await getPosition();
    const position = {
      latitude: positionObj.coords.latitude,
      longitude: positionObj.coords.longitude,
    };

    // Reverse geocoding can suggest locality fields. The customer enters the street.
    const addressObj = await getAddress(position);
    const location = addressObj?.countryCode === "US" ? {
      city: addressObj.city || addressObj.locality || "",
      state: /^US-[A-Z]{2}$/.test(addressObj.principalSubdivisionCode || "") ? addressObj.principalSubdivisionCode.slice(3) : "",
      zip: /^\d{5}(?:-\d{4})?$/.test(addressObj.postcode || "") ? addressObj.postcode : "",
    } : {};

    // 3) Then we return an object with the data that we are interested in.
    // Payload of the FULFILLED state
    return { position, location };
  }
);

const initialState = {
  username: '',
  status: 'idle',
  position: {},
  error: '',
};

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    updateName(state, action) {
      state.username = action.payload;
    },
    clearAddress(state) {
      state.position = {};
      state.error = '';
      state.status = 'idle';
    },
  },
  extraReducers: (builder) =>
    builder
      .addCase(fetchAddress.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(fetchAddress.fulfilled, (state, action) => {
        state.position = action.payload.position;
        state.status = 'idle';
      })
      .addCase(fetchAddress.rejected, (state) => {
        state.status = 'error';
        state.error =
          'There was a problem getting your address. Make sure to fill this field!';
      }),
});

export const { updateName, clearAddress } = userSlice.actions;

export default userSlice.reducer;
