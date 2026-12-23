import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiBearerAuth,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../generated/prisma/client';
import { CreateResourceDto } from './dto/create-resource.dto';
import { ListResourcesQueryDto } from './dto/list-resources-query.dto';
import { PaginatedResourcesResponseDto, ResourceResponseDto } from './dto/resource-response.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { ResourcesService } from './resources.service';

const resourceIdPipe = new ParseUUIDPipe({
  exceptionFactory: () => new BadRequestException('O identificador deve ser um UUID válido.'),
});

@ApiTags('Recursos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Informe um token de acesso válido de um usuário ativo.' })
@Controller('resources')
export class ResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiForbiddenResponse({ description: 'Somente administradores podem cadastrar recursos.' })
  @ApiOperation({ summary: 'Cadastrar um recurso', description: 'Cria uma sala ou equipamento com código único. Requer permissão de administrador.' })
  @ApiCreatedResponse({ description: 'Recurso cadastrado.', type: ResourceResponseDto })
  @ApiBadRequestResponse({ description: 'Campos inválidos ou não reconhecidos.' })
  @ApiConflictResponse({ description: 'Já existe um recurso com o código informado.' })
  create(@Body() dto: CreateResourceDto): Promise<ResourceResponseDto> {
    return this.resourcesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar recursos', description: 'Retorna uma página de salas e equipamentos, ordenados por criação (mais recentes primeiro) e identificador. Filtros podem ser combinados.' })
  @ApiOkResponse({ description: 'Recursos e metadados da paginação.', type: PaginatedResourcesResponseDto })
  @ApiBadRequestResponse({ description: 'Paginação ou filtros inválidos.' })
  findAll(@Query() query: ListResourcesQueryDto): Promise<PaginatedResourcesResponseDto> {
    return this.resourcesService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consultar um recurso' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Identificador do recurso.', example: '10c96d67-a31c-4daf-983e-03a0a6515840' })
  @ApiOkResponse({ description: 'Recurso encontrado.', type: ResourceResponseDto })
  @ApiBadRequestResponse({ description: 'O identificador deve ser um UUID válido.' })
  @ApiNotFoundResponse({ description: 'Recurso não encontrado.' })
  findOne(@Param('id', resourceIdPipe) id: string): Promise<ResourceResponseDto> {
    return this.resourcesService.findOne(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiForbiddenResponse({ description: 'Somente administradores podem atualizar recursos.' })
  @ApiOperation({ summary: 'Atualizar um recurso', description: 'Altera somente os campos enviados. Envie active: false para desativar o recurso ou description: null para limpar a descrição. É obrigatório enviar pelo menos um campo.' })
  @ApiParam({ name: 'id', format: 'uuid', description: 'Identificador do recurso.', example: '10c96d67-a31c-4daf-983e-03a0a6515840' })
  @ApiOkResponse({ description: 'Recurso atualizado.', type: ResourceResponseDto })
  @ApiBadRequestResponse({ description: 'Identificador, campos inválidos ou corpo vazio.' })
  @ApiNotFoundResponse({ description: 'Recurso não encontrado.' })
  @ApiConflictResponse({ description: 'Já existe outro recurso com o código informado.' })
  update(
    @Param('id', resourceIdPipe) id: string,
    @Body() dto: UpdateResourceDto,
  ): Promise<ResourceResponseDto> {
    return this.resourcesService.update(id, dto);
  }
}
