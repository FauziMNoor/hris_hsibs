import TextField from '@mui/material/TextField';
import Autocomplete from '@mui/material/Autocomplete';

export default function StaffingServiceBranchesField({
  branches,
  locationId,
  value,
  onChange,
  disabled,
}) {
  const options = branches.filter((branch) => branch.id !== locationId);
  return (
    <Autocomplete
      multiple
      fullWidth
      options={options}
      getOptionLabel={(branch) => branch.name}
      isOptionEqualToValue={(option, selected) => option.id === selected.id}
      value={options.filter((branch) => value.includes(branch.id))}
      disabled={disabled || !locationId || !options.length}
      onChange={(_, selected) => onChange(selected.map((branch) => branch.id))}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Cabang lain yang dilayani"
          helperText={
            locationId
              ? 'Opsional. Dukungan jarak jauh; jam hanya dicatat pada lokasi kerja.'
              : 'Pilih lokasi kerja terlebih dahulu.'
          }
        />
      )}
    />
  );
}
