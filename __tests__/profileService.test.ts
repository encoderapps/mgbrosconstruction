import { fetchProfile, updateProfile } from '../src/services/profileService';
import { salesforceGet, salesforceSend } from '../src/services/salesforceClient';
import { ProfileApiResponse, UpdateProfileApiPayload } from '../src/types';
import { splitCompanyAddress } from '../src/utils/address';

jest.mock('../src/services/salesforceClient', () => ({
  salesforceGet: jest.fn(),
  salesforceSend: jest.fn(),
}));

const mockedGet = salesforceGet as jest.MockedFunction<typeof salesforceGet>;
const mockedSend = salesforceSend as jest.MockedFunction<typeof salesforceSend>;
const ACCOUNT_ID = '001QL000049whmvYAA';

afterEach(() => {
  mockedGet.mockReset();
  mockedSend.mockReset();
});

// The sandbox responses.
const fetched: ProfileApiResponse = {
  success: true,
  phone: '2025550169',
  message: 'Profile fetched successfully.',
  email: 'deepanshu.new@example.com',
  companyAddress: '850 Lincoln Street, Denver, 80203, United States',
  company: 'Deepanshu Builders LLC',
  accountId: ACCOUNT_ID,
};

describe('fetchProfile', () => {
  it('GETs /getprofile/{accountId} and maps the response', async () => {
    mockedGet.mockResolvedValueOnce(fetched);
    await expect(fetchProfile(ACCOUNT_ID)).resolves.toEqual({
      accountId: ACCOUNT_ID,
      company: 'Deepanshu Builders LLC',
      email: 'deepanshu.new@example.com',
      phone: '2025550169',
      companyAddress: '850 Lincoln Street, Denver, 80203, United States',
    });
    expect(mockedGet).toHaveBeenCalledWith(expect.stringMatching(/\/services\/apexrest\/getprofile\/001QL000049whmvYAA$/), {});
  });

  it('throws the API message when success is false', async () => {
    const failed: ProfileApiResponse = { success: false, message: 'Account not found.' };
    mockedGet.mockResolvedValueOnce(failed);
    await expect(fetchProfile(ACCOUNT_ID)).rejects.toThrow('Account not found.');
  });
});

describe('updateProfile', () => {
  const payload: UpdateProfileApiPayload = {
    email: 'deepanshu.new@example.com',
    phone: '2025550169',
    company: 'Deepanshu Builders LLC',
    companyAddress: {
      street: '850 Lincoln Streets',
      city: 'Denvers',
      state: 'Colorado',
      postalCode: '80208',
      country: 'United States',
    },
  };

  it('PATCHes /updateprofile/{accountId} and returns the saved profile', async () => {
    const saved: ProfileApiResponse = {
      ...fetched,
      message: 'Profile updated successfully.',
      companyAddress: '850 Lincoln Streets, Denvers, 80208, United States',
    };
    mockedSend.mockResolvedValueOnce(saved);
    const result = await updateProfile(ACCOUNT_ID, payload);
    expect(result.message).toBe('Profile updated successfully.');
    expect(result.profile.companyAddress).toBe('850 Lincoln Streets, Denvers, 80208, United States');
    expect(mockedSend).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'patch',
        url: expect.stringMatching(/\/services\/apexrest\/updateprofile\/001QL000049whmvYAA$/),
        data: payload,
      }),
      expect.any(String),
    );
  });

  it('throws the API message when success is false', async () => {
    const failed: ProfileApiResponse = { success: false, message: 'Invalid email.' };
    mockedSend.mockResolvedValueOnce(failed);
    await expect(updateProfile(ACCOUNT_ID, payload)).rejects.toThrow('Invalid email.');
  });
});

describe('splitCompanyAddress', () => {
  it('splits the profile address, which ends with the country and has no state', () => {
    expect(splitCompanyAddress('850 Lincoln Street, Denver, 80203, United States')).toEqual({
      street: '850 Lincoln Street',
      city: 'Denver',
      state: '',
      zipCode: '80203',
      country: 'United States',
    });
  });

  it('keeps a state when the address has one', () => {
    expect(splitCompanyAddress('850 Lincoln Street, Denver, Colorado, 80203, United States')).toEqual({
      street: '850 Lincoln Street',
      city: 'Denver',
      state: 'CO',
      zipCode: '80203',
      country: 'United States',
    });
  });

  it('handles an address without a country, or none at all', () => {
    expect(splitCompanyAddress('185 N Addison Rd, Wood Dale, IL, 60007')).toEqual({
      street: '185 N Addison Rd',
      city: 'Wood Dale',
      state: 'IL',
      zipCode: '60007',
      country: '',
    });
    expect(splitCompanyAddress(null)).toEqual({ street: '', city: '', state: '', zipCode: '', country: '' });
  });
});
