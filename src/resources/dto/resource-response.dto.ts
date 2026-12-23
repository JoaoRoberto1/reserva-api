import { ApiProperty } from '@nestjs/swagger';
import { ResourceType } from '../../generated/prisma/client';

export class ResourceResponseDto {
  @ApiProperty({ format: 'uuid', example: '10c96d67-a31c-4daf-983e-03a0a6515840' })
  id!: string;

  @ApiProperty({ example: 'SALA-01' })
  code!: string;

  @ApiProperty({ example: 'Sala de reunião principal' })
  name!: string;

  @ApiProperty({ enum: ResourceType, enumName: 'ResourceType', example: ResourceType.ROOM })
  type!: ResourceType;

  @ApiProperty({ example: 'Fortaleza · 2º andar' })
  location!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Sala com capacidade para 8 pessoas.' })
  description!: string | null;

  @ApiProperty({ example: true })
  active!: boolean;

  @ApiProperty({ type: String, format: 'date-time', example: '2026-12-23T14:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', example: '2026-12-23T14:00:00.000Z' })
  updatedAt!: Date;
}

export class PaginationMetaDto {
  @ApiProperty({ example: 1, minimum: 1 })
  page!: number;

  @ApiProperty({ example: 10, minimum: 1, maximum: 50 })
  limit!: number;

  @ApiProperty({ example: 23, minimum: 0, description: 'Total de recursos que atendem aos filtros.' })
  total!: number;

  @ApiProperty({ example: 3, minimum: 0, description: 'Quantidade de páginas. Zero quando não há resultados.' })
  totalPages!: number;
}

export class PaginatedResourcesResponseDto {
  @ApiProperty({ type: [ResourceResponseDto] })
  data!: ResourceResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
