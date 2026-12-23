import { PartialType } from '@nestjs/swagger';
import { CreateResourceDto } from './create-resource.dto';

// A opção impede que null seja tratado como um campo ausente.
// A descrição continua aceitando null por sua validação explícita no DTO base.
export class UpdateResourceDto extends PartialType(CreateResourceDto, {
  skipNullProperties: false,
}) {}
